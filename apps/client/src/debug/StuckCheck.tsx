import { useThree } from '@react-three/fiber';
import type { EntityId } from '@roe/shared';
import { useEffect } from 'react';
import { InstancedMesh, Matrix4, Vector3, type Camera, type Scene } from 'three';
import { useNetStore, netGame } from '../net/session';
import { renderedUnits } from '../render/units/renderedUnits';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { usePlacementStore } from '../state/placementStore';
import { useSelectionStore } from '../state/selectionStore';
import { useCommandModeStore } from '../state/commandModeStore';
import { installGpuShadow, sentToGpu } from './gpuShadow';
import { STUCK_CHECK } from './stuckFlag';
import { describeUnit, findAnomalies, lasting } from './stuckRules';

// Before anything is drawn: the first uploads must be seen.
if (STUCK_CHECK) installGpuShadow();

/** How near a click (px) something counts as clicked on. */
const NEAR = 30;
const CHECK_MS = 1000;
const LOG_LIMIT = 400;

const log: string[] = [];
function note(line: string, warn = false) {
  const stamped = `[stuck t${useGameStore.getState().state.tick}] ${line}`;
  log.push(stamped);
  if (log.length > LOG_LIMIT) log.shift();
  console[warn ? 'warn' : 'log'](stamped);
}

const describe = (id: EntityId) => {
  const { state } = useGameStore.getState();
  const unit = state.units.find((u) => u.id === id);
  return unit ? describeUnit(state, unit, LOCAL_PLAYER) : `#${id}: no such unit any more`;
};

/** The matrices as the graphics card has them, of every unit body being drawn. */
function drawnBodies(scene: Scene) {
  const bodies: { position: Vector3; stale: boolean }[] = [];
  const matrix = new Matrix4();
  const seen = new Set<unknown>();
  scene.traverseVisible((object) => {
    if (!(object instanceof InstancedMesh) || !object.geometry.getAttribute('aTeam')) return;
    const array = object.instanceMatrix.array;
    // The silhouettes share the body's transforms.
    if (seen.has(array)) return;
    seen.add(array);
    const sent = sentToGpu(array);
    if (!sent) return;
    const anim = object.geometry.getAttribute('aAnim').array;
    const sentAnim = sentToGpu(anim);
    for (let i = 0; i < object.count; i++) {
      matrix.fromArray(sent, i * 16);
      const stale =
        sent.subarray(i * 16, i * 16 + 16).some((v, k) => v !== array[i * 16 + k]) ||
        (sentAnim?.subarray(i * 4, i * 4 + 4).some((v, k) => v !== anim[i * 4 + k]) ?? false);
      bodies.push({ position: new Vector3().setFromMatrixPosition(matrix), stale });
    }
  });
  return bodies;
}

/** Where the drawn picture on the card differs from what the code holds. */
function pictureAnomalies(scene: Scene): string[] {
  const bodies = drawnBodies(scene);
  if (bodies.length === 0) return [];
  const found: string[] = [];
  if (bodies.some((b) => b.stale)) found.push('the graphics card holds old unit data');
  const units = [...renderedUnits.values()];
  const ghosts = bodies.filter(
    (b) => !units.some((u) => Math.hypot(u.x - b.position.x, u.z - b.position.z) < 0.5),
  );
  if (ghosts.length > 0) {
    const { x, z } = (ghosts[0] as (typeof ghosts)[number]).position;
    found.push(`a unit is drawn where there is none, near ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
  return found;
}

function connection(): string {
  const { phase, hold, connected, desync } = useNetStore.getState();
  return `net ${phase}, hold ${hold?.kind ?? 'none'}, connected ${connected}, ticks waiting ${netGame.waiting}, desync ${desync ?? 'none'}`;
}

/** Screen position (client px) of a point on the ground, at a unit's middle. */
function onScreen(camera: Camera, rect: DOMRect, x: number, y: number, z: number) {
  const point = new Vector3(x, y + 0.7, z).project(camera);
  if (point.z > 1) return null;
  return {
    x: rect.left + ((point.x + 1) / 2) * rect.width,
    y: rect.top + ((1 - point.y) / 2) * rect.height,
  };
}

/** What was under the pointer at a click, and whether it got selected. */
function reportClick(camera: Camera, scene: Scene, element: HTMLElement, x: number, y: number) {
  const rect = element.getBoundingClientRect();
  const distance = (p: { x: number; y: number } | null) =>
    p ? Math.hypot(p.x - x, p.y - y) : NEAR;
  let nearest: { id: EntityId; px: number; y: number } | null = null;
  for (const unit of renderedUnits.values()) {
    const px = distance(onScreen(camera, rect, unit.x, unit.y + unit.lift, unit.z));
    if (px < NEAR && (!nearest || px < nearest.px)) nearest = { id: unit.id, px, y: unit.y };
  }
  const selected = useSelectionStore.getState();
  const tool = usePlacementStore.getState().selected;
  const mode = useCommandModeStore.getState().mode;
  const extra = `selected [${selected.units.join(', ')}] building ${selected.building ?? '-'}, build tool ${tool ?? 'off'}, mode ${mode ?? '-'}`;
  if (!nearest) {
    const drawn = drawnBodies(scene).some(
      (b) => distance(onScreen(camera, rect, b.position.x, b.position.y, b.position.z)) < NEAR,
    );
    const line = drawn ? 'clicked a unit that is drawn but does not exist' : 'clicked no unit';
    note(`${line}; ${extra}`, drawn);
    return line;
  }
  const line = describe(nearest.id);
  const missed = line.endsWith('selectable') && !selected.units.includes(nearest.id);
  note(`clicked ${line}; ${extra}`, missed);
  return missed ? `NOT SELECTED: ${line}` : line;
}

/**
 * The stuck-unit check (`?debug=stuck`, also in the production build): says in the console
 * and in a line at the top of the screen what each click hit according to the simulation,
 * warns when the simulation, the picture and the graphics card disagree for a few seconds,
 * and saves everything to a file with F8.
 */
export function StuckCheck() {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const element = useThree((s) => s.gl.domElement);

  useEffect(() => {
    if (!STUCK_CHECK) return;
    const banner = document.createElement('div');
    banner.style.cssText =
      'position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:50;max-width:80vw;' +
      'padding:4px 10px;background:#000c;color:#fff;font:12px monospace;pointer-events:none';
    banner.textContent = 'Stuck check on. Click the stuck unit, then press F8.';
    document.body.append(banner);

    const keep = lasting(3);
    const timer = setInterval(() => {
      if (document.hidden) return;
      const { state } = useGameStore.getState();
      const found = keep([
        ...findAnomalies(state, renderedUnits, LOCAL_PLAYER),
        ...pictureAnomalies(scene),
      ]);
      for (const line of found) {
        const id = /^#(\d+)/.exec(line)?.[1];
        note(`${line}${id ? ` — ${describe(Number(id))}` : ''}; ${connection()}`, true);
        banner.textContent = `${line} (F8 saves a report)`;
      }
    }, CHECK_MS);

    let down: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
    };
    const onUp = (event: PointerEvent) => {
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return;
      const { clientX: x, clientY: y, button } = event;
      // After the game's own handlers have acted on it.
      setTimeout(() => {
        if (button === 0) banner.textContent = reportClick(camera, scene, element, x, y);
        const ids = useSelectionStore.getState().units.slice(0, 6);
        if (button !== 2 || ids.length === 0) return;
        note(`ordered [${ids.join(', ')}]; ${connection()}`);
        setTimeout(() => {
          for (const id of ids) note(`2 s after the order: ${describe(id)}`);
        }, 2000);
      });
    };
    const save = () => {
      const { state } = useGameStore.getState();
      const report = {
        browser: navigator.userAgent,
        player: LOCAL_PLAYER,
        connection: connection(),
        tick: state.tick,
        selected: useSelectionStore.getState().units,
        units: state.units.filter((u) => u.ownerId === LOCAL_PLAYER),
        drawn: [...renderedUnits.values()],
        buildings: state.buildings,
        construction: state.construction,
        log,
      };
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(report)]));
      link.download = `roe-stuck-${LOCAL_PLAYER}-tick-${state.tick}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'F8') save();
    };
    element.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    // For automated checks of production builds, which can't import the sources.
    Object.assign(window, {
      __roeStuck: { store: useGameStore, drawn: renderedUnits, log, camera, element },
    });
    return () => {
      clearInterval(timer);
      banner.remove();
      element.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [camera, scene, element]);

  return null;
}
