import type { Camera } from 'three';
import { canRally, type BuildingInstance } from '@roe/sim';
import { commandFeedback } from '../render/commands/commandFeedback';
import { useCommandModeStore } from '../state/commandModeStore';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { useSelectionStore } from '../state/selectionStore';
import { orderPoint, pickPointerTarget, type PointerTarget } from './pointerTarget';
import { rallyTarget } from './rallyTarget';

/** The selected building, if it is the local player's own and can have a rally point. */
export function rallyBuilding(): BuildingInstance | null {
  const { units, building: id } = useSelectionStore.getState();
  if (units.length > 0 || id === null) return null;
  const building = useGameStore.getState().state.buildings.find((b) => b.id === id);
  return building && building.ownerId === LOCAL_PLAYER && canRally(building.type) ? building : null;
}

/** Button or hotkey: the next click on the map sets the rally point. */
export function startRally(): void {
  if (rallyBuilding()) useCommandModeStore.getState().setMode('rally');
}

export function clearRally(buildingId: number): void {
  useGameStore.getState().dispatch({ type: 'setRally', buildingId, target: null });
}

/** Sends the command for what was picked; a marker shows where an accepted point is. */
function setRally(target: PointerTarget): void {
  const building = rallyBuilding();
  if (!building) return;
  const found = rallyTarget(building, target, LOCAL_PLAYER, orderPoint);
  if (found === undefined) return;
  const { dispatch, heights } = useGameStore.getState();
  const result = dispatch({ type: 'setRally', buildingId: building.id, target: found });
  if (result.ok && found) {
    const { x, z } = found;
    commandFeedback.push({ kind: 'move', x, y: heights.getHeightAt(x, z), z });
  }
}

/** A click or tap in the 3D view at (x, y). */
export function rallyAtPointer(
  element: HTMLElement,
  camera: Camera,
  x: number,
  y: number,
  reach = 1,
): void {
  setRally(pickPointerTarget(element, camera, x, y, reach));
}

/** A click on the minimap at a world point. */
export function rallyAtPoint(x: number, z: number): void {
  const point = orderPoint(x, z);
  const building = rallyBuilding();
  if (!point || !building) return;
  useGameStore
    .getState()
    .dispatch({ type: 'setRally', buildingId: building.id, target: { x: point.x, z: point.z } });
}
