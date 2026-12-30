import { isExplored, toPlacedFootprint, VISION_CELL } from '@roe/sim';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { activeFights } from '../../combat/fightWatch';
import { orderToGround } from '../../input/groundOrders';
import { orderPoint } from '../../input/pointerTarget';
import { LONG_PRESS_MS, TOUCH_SLOP } from '../../input/touch/gestures';
import { rallyAtPoint, rallyBuilding } from '../../input/rally';
import { selectionKinds } from '../../input/selectionKinds';
import { cameraRig } from '../../render/camera/cameraRig';
import { knownBuildings, localVision, shownAt } from '../../render/fog/knowledge';
import { useCommandModeStore } from '../../state/commandModeStore';
import { useGameStore } from '../../state/gameStore';
import { useCompact } from '../../state/layout';
import { isTouchEvent } from '../../state/inputStore';
import { useSelectionStore } from '../../state/selectionStore';
import { useSettingsStore } from '../../state/settingsStore';
import { MINIMAP_FIGHT_REDRAW_MS, MINIMAP_REDRAW_MS, MINIMAP_SIZE } from './constants';
import { COMPACT_MINIMAP_LARGE, COMPACT_MINIMAP_SIZE } from './constants';
import {
  createGroundImage,
  drawBuildings,
  drawFights,
  drawGraves,
  drawTerrain,
  drawUnits,
  drawView,
  offscreen,
  paintFog,
} from './layers';
import { drawCaveMarks, mouthsOf } from './caveMarks';
import { minimapTransform } from './transform';
import { viewRectangle } from './viewRect';
import { withShrineHolders } from '../../state/shrines';

/** Draws the minimap on `canvas`, reusing the layers that haven't changed. */
function createPainter(canvas: HTMLCanvasElement, pixelRatio: number) {
  const { world } = useGameStore.getState();
  const pixels = canvas.width;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const transform = minimapTransform(world.map.size, pixels);
  const ground = createGroundImage(world);
  const terrain = offscreen(pixels, pixels);
  let terrainNodes: unknown = null;
  let fog: ReturnType<typeof offscreen> | null = null;
  let fogVersion = -1;
  /** The vision painted last: the dev inspector can switch to another player's. */
  let fogOf: unknown = null;

  const mouths = world.cave ? mouthsOf(world.cave) : [];

  return () => {
    const { state } = useGameStore.getState();
    // Changes only when a unit of wood or stone is taken; redraw when one runs out.
    const depleted = Object.values(state.resourceNodes).filter((left) => left === 0).length;
    if (terrainNodes !== depleted) {
      terrainNodes = depleted;
      drawTerrain(terrain.context, world, ground, state.resourceNodes, transform);
    }
    context.drawImage(terrain.canvas, 0, 0);
    drawBuildings(
      context,
      withShrineHolders(knownBuildings(state), state.shrines),
      (building) => toPlacedFootprint(building).footprint,
      transform,
      pixelRatio,
    );
    const vision = localVision();
    if (vision && !useSettingsStore.getState().revealMap) {
      fog ??= offscreen(vision.columns, vision.rows);
      if (fogOf !== vision || fogVersion !== vision.version) {
        fogOf = vision;
        fogVersion = vision.version;
        paintFog(fog.context, vision);
      }
      // Scaled up with smoothing, which softens the cell edges like the 3D fog.
      const covered = vision.columns * VISION_CELL * transform.scale;
      context.drawImage(fog.canvas, 0, 0, covered, covered);
    }
    drawUnits(context, state.units, (u) => shownAt(u.ownerId, u.x, u.z), transform, pixelRatio);
    const graves = state.graves.filter((g) => shownAt(g.ownerId, g.x, g.z));
    drawGraves(context, graves, transform, pixelRatio);
    const cave = world.cave;
    if (cave) {
      const dragon =
        state.cave?.dragon.mode === 'awake' || state.cave?.dragon.mode === 'returning'
          ? state.units.find((u) => u.id === state.cave?.dragonId)
          : undefined;
      drawCaveMarks(
        context,
        {
          mouths,
          lair:
            cave.lair && (!vision || isExplored(vision, cave.lair.x, cave.lair.z))
              ? cave.lair
              : null,
          dragon: dragon && shownAt(null, dragon.x, dragon.z) ? { x: dragon.x, z: dragon.z } : null,
        },
        transform,
        pixelRatio,
        performance.now(),
      );
    }
    const rig = cameraRig.current;
    if (rig) drawView(context, viewRectangle(rig.viewCorners()), transform, pixelRatio);
    // On top: a fight in view must not be crossed out by the view's outline.
    drawFights(context, activeFights(), performance.now(), transform, pixelRatio);
  };
}

/** The world point under the pointer; outside the minimap, the nearest point on it. */
function pointerWorld(event: ReactPointerEvent<HTMLCanvasElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  const size = useGameStore.getState().world.map.size;
  return minimapTransform(size, rect.width).toWorld(
    (event.clientX - rect.left) / rect.width,
    (event.clientY - rect.top) / rect.height,
  );
}

/** Sends the selected units to a minimap point, if they can get near it. */
function sendSelected(type: 'moveUnits' | 'attackMove', x: number, z: number): void {
  const unitIds = useSelectionStore.getState().units;
  if (unitIds.length === 0) return;
  const destination = orderPoint(x, z);
  if (destination) orderToGround(type, unitIds, destination);
}

/**
 * The whole playable area, north up, as the local player knows it: terrain, fog, walls,
 * buildings and units in their owners' colors, where the player is fighting, and what the
 * camera shows. Left click or
 * drag moves the camera; right click sends the selected units there. While attack-move
 * waits (F), a left click attack-moves instead.
 */
export function Minimap() {
  // The compact HUD's map is small, with a button to look closer.
  const compact = useCompact();
  const [large, setLarge] = useState(false);
  const size = !compact ? MINIMAP_SIZE : large ? COMPACT_MINIMAP_LARGE : COMPACT_MINIMAP_SIZE;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const redrawRef = useRef<() => void>(() => {});
  const dragging = useRef(false);
  /** A finger that may still be a tap or a long press. */
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  const endPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pixelRatio = Math.min(window.devicePixelRatio, 2);
    canvas.width = canvas.height = Math.round(size * pixelRatio);
    const paint = createPainter(canvas, pixelRatio);
    redrawRef.current = paint;
    paint();
    let painted = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      // Slack for the timer's own unevenness, so a slow redraw isn't a tick late.
      if (activeFights().length === 0 && now - painted < MINIMAP_REDRAW_MS - 10) return;
      painted = now;
      paint();
    }, MINIMAP_FIGHT_REDRAW_MS);
    return () => window.clearInterval(timer);
  }, [size]);

  const lookAt = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const { x, z } = pointerWorld(event);
    cameraRig.current?.lookAt(x, z);
    // The view outline follows the drag at once, not only at the next timed redraw.
    redrawRef.current();
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const modes = useCommandModeStore.getState();
    if (event.button === 2) {
      // As in the 3D view, a right click cancels a waiting attack-move.
      if (modes.mode) modes.setMode(null);
      else {
        const { x, z } = pointerWorld(event);
        if (rallyBuilding()) rallyAtPoint(x, z);
        else sendSelected('moveUnits', x, z);
      }
      return;
    }
    if (event.button !== 0) return;
    if (modes.mode === 'rally') {
      const { x, z } = pointerWorld(event);
      rallyAtPoint(x, z);
      modes.setMode(null);
      return;
    }
    if (modes.mode === 'attackMove' && selectionKinds().fighters) {
      const { x, z } = pointerWorld(event);
      sendSelected('attackMove', x, z);
      if (!event.shiftKey) modes.setMode(null);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (isTouchEvent(event) && useSelectionStore.getState().units.length > 0) {
      // With units selected, a finger may be sending them: move the view only on a tap or
      // a drag, and send them on a long press.
      endPress();
      const { x, z } = pointerWorld(event);
      const timer = window.setTimeout(() => {
        press.current = null;
        sendSelected('moveUnits', x, z);
        navigator.vibrate?.(15);
      }, LONG_PRESS_MS);
      press.current = { x: event.clientX, y: event.clientY, timer };
      return;
    }
    dragging.current = true;
    lookAt(event);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = press.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > TOUCH_SLOP) {
      endPress();
      dragging.current = true;
    }
    if (dragging.current) lookAt(event);
  };

  const stopDragging = () => {
    dragging.current = false;
    endPress();
  };

  return (
    <section className={`minimap hud-panel ${large ? 'is-large' : ''}`} aria-label="Minimap">
      {compact && (
        <button
          type="button"
          className="selection-action minimap-size"
          aria-label={large ? 'Smaller map' : 'Larger map'}
          onClick={() => setLarge(!large)}
        >
          {large ? '✕' : '⤢'}
        </button>
      )}
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => {
          // Still pending: a short tap.
          if (press.current) lookAt(event);
          stopDragging();
        }}
        onLostPointerCapture={stopDragging}
        onContextMenu={(event) => event.preventDefault()}
      />
    </section>
  );
}
