import type { Camera } from 'three';
import { commandFeedback } from '../render/commands/commandFeedback';
import { unitsInBox } from '../render/picking/screenPick';
import { useCommandModeStore } from '../state/commandModeStore';
import { useGameStore } from '../state/gameStore';
import { useSelectionStore } from '../state/selectionStore';
import { attackMoveIntent, commandIntent, type CommandIntent } from './cursorKind';
import { orderToGround } from './groundOrders';
import { ownUnitIds, pickPointerTarget } from './pointerTarget';
import { selectionKinds } from './selectionKinds';
import { showWorkerHint } from './workerClick';

/** Left click: a unit, else a building, else nothing. Shift adds/removes units. */
export function clickSelect(
  element: HTMLElement,
  camera: Camera,
  x: number,
  y: number,
  add: boolean,
  reach = 1,
) {
  const selection = useSelectionStore.getState();
  const target = pickPointerTarget(element, camera, x, y, reach);
  const unit = target.unitId;
  if (unit !== null) {
    if (!add) selection.selectUnits([unit]);
    else if (selection.units.includes(unit)) {
      selection.selectUnits(selection.units.filter((id) => id !== unit));
    } else selection.selectUnits([...selection.units, unit]);
    return;
  }
  if (add) return;
  // A worker can't be selected: say so, and let the click go on to what is behind it.
  showWorkerHint(element, camera, x, y);
  selection.selectBuilding(target.building?.id ?? null);
}

/** Left drag: every own unit inside the box. Shift adds to the current selection. */
export function boxSelect(
  element: HTMLElement,
  camera: Camera,
  from: { x: number; y: number },
  x: number,
  y: number,
  add: boolean,
) {
  const selection = useSelectionStore.getState();
  const rect = element.getBoundingClientRect();
  const boxed = unitsInBox(ownUnitIds(), camera, rect, from.x, from.y, x, y);
  selection.selectUnits(add ? [...new Set([...selection.units, ...boxed])] : boxed);
}

/** Attacks `targetId` with the selected units; a red marker under the target when accepted. */
function attackUnit(unitIds: readonly number[], targetId: number) {
  const { dispatch, heights, state } = useGameStore.getState();
  const result = dispatch({ type: 'attack', unitIds: [...unitIds], targetId });
  const target =
    state.units.find((u) => u.id === targetId) ?? state.buildings.find((b) => b.id === targetId);
  if (result.ok && target) {
    commandFeedback.push({
      kind: 'move',
      x: target.x,
      y: heights.getHeightAt(target.x, target.z),
      z: target.z,
      attack: true,
    });
  }
}

/**
 * Left click while attack-move waits (F): attack the enemy under the pointer, or
 * attack-move to the point. Shift keeps the mode for further orders.
 */
export function attackMoveSelected(
  element: HTMLElement,
  camera: Camera,
  x: number,
  y: number,
  keep: boolean,
  reach = 1,
) {
  const unitIds = useSelectionStore.getState().units;
  const intent: CommandIntent = attackMoveIntent(
    pickPointerTarget(element, camera, x, y, reach),
    selectionKinds(unitIds),
  );
  if (intent.kind === 'attack') attackUnit(unitIds, intent.targetId);
  else if (intent.kind === 'move') {
    orderToGround('attackMove', unitIds, intent.destination);
  } else return;
  if (!keep) useCommandModeStore.getState().setMode(null);
}

/** X: the selected units stop what they are doing. */
export function stopSelected() {
  useCommandModeStore.getState().setMode(null);
  const unitIds = useSelectionStore.getState().units;
  if (unitIds.length > 0) useGameStore.getState().dispatch({ type: 'stop', unitIds: [...unitIds] });
}

/** F: attack-move waits for a target click, if any selected unit fights. */
export function startAttackMove() {
  if (selectionKinds().fighters) useCommandModeStore.getState().setMode('attackMove');
}

/**
 * Right click with units selected (see `commandIntent`): attack an enemy (soldiers),
 * build an own construction site or repair a damaged own building, harvest a tree or rock, or walk
 * (to the nearest reachable ground when the click isn't on any). Only a click with nothing
 * reachable anywhere near does nothing, matching the "not allowed" cursor. Accepted commands get a marker.
 */
export function commandSelected(
  element: HTMLElement,
  camera: Camera,
  x: number,
  y: number,
  reach = 1,
) {
  const unitIds = useSelectionStore.getState().units;
  if (unitIds.length === 0) return;
  const target = pickPointerTarget(element, camera, x, y, reach);
  const intent = commandIntent(target, selectionKinds(unitIds));
  const { dispatch, heights } = useGameStore.getState();
  if (intent.kind === 'attack') {
    attackUnit(unitIds, intent.targetId);
  } else if (intent.kind === 'revive') {
    const { state } = useGameStore.getState();
    const grave = state.graves.find((g) => g.id === intent.graveId);
    const result = dispatch({ type: 'revive', unitIds: [...unitIds], graveId: intent.graveId });
    if (result.ok && grave) {
      const y = heights.getHeightAt(grave.x, grave.z);
      commandFeedback.push({ kind: 'move', x: grave.x, y, z: grave.z });
    }
  } else if (intent.kind === 'build' && target.building) {
    const site = target.building;
    const result = dispatch({ type: 'assignBuilders', unitIds: [...unitIds], siteId: site.id });
    if (result.ok) {
      commandFeedback.push({ kind: 'build', site, groundY: heights.getHeightAt(site.x, site.z) });
    }
  } else if (intent.kind === 'repair' && target.building) {
    const { building } = target;
    const result = dispatch({ type: 'repair', unitIds: [...unitIds], buildingId: building.id });
    if (result.ok) {
      const groundY = heights.getHeightAt(building.x, building.z);
      commandFeedback.push({ kind: 'build', site: building, groundY });
    }
  } else if (intent.kind === 'gather') {
    const { node } = intent;
    const result = dispatch({ type: 'gather', unitIds: [...unitIds], nodeId: node.id });
    if (result.ok) {
      commandFeedback.push({
        kind: 'move',
        x: node.x,
        y: heights.getHeightAt(node.x, node.z),
        z: node.z,
      });
    }
  } else if (intent.kind === 'move') {
    orderToGround('moveUnits', unitIds, intent.destination);
  }
}

/** Every own unit on screen of the kind of `unitId` (a double tap or click). */
export function selectKind(element: HTMLElement, camera: Camera, unitId: number) {
  const { units } = useGameStore.getState().state;
  const type = units.find((u) => u.id === unitId)?.type;
  const ids = new Set(units.filter((u) => u.type === type).map((u) => u.id));
  const rect = element.getBoundingClientRect();
  const { left, top, right, bottom } = rect;
  const same = ownUnitIds().filter((id) => ids.has(id));
  useSelectionStore
    .getState()
    .selectUnits(unitsInBox(same, camera, rect, left, top, right, bottom));
}
