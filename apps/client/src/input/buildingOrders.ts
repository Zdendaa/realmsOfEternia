import { isDemolishable, isSerfKind } from '@roe/game-data';
import type { EntityId } from '@roe/shared';
import {
  isAlive,
  quarterTurnsToRadians,
  type BuildingInstance,
  type PlaceBuildingCommand,
} from '@roe/sim';
import { commandFeedback } from '../render/commands/commandFeedback';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { useSelectionStore } from '../state/selectionStore';

/**
 * The selected serfs, to send to a site the player is placing (`builderIds`); none when
 * no serf is selected, so placing works as before.
 */
export function selectedBuilders(): { builderIds?: EntityId[] } {
  const selected = new Set(useSelectionStore.getState().units);
  if (selected.size === 0) return {};
  const serfs = useGameStore
    .getState()
    .state.units.filter(
      (u) => selected.has(u.id) && u.ownerId === LOCAL_PLAYER && isSerfKind(u.type) && isAlive(u),
    )
    .map((u) => u.id);
  return serfs.length > 0 ? { builderIds: serfs } : {};
}

/**
 * The build marker on a site just placed with builders sent to it. The site only exists
 * from the next tick on (and its id is given then), so the marker is drawn from the command.
 */
export function markPlacedSite(command: PlaceBuildingCommand): void {
  const { heights } = useGameStore.getState();
  const site: BuildingInstance = {
    id: -1,
    type: command.building,
    x: command.x,
    z: command.z,
    rotation: quarterTurnsToRadians(command.quarterTurns),
    ownerId: LOCAL_PLAYER,
    status: 'construction',
  };
  commandFeedback.push({ kind: 'build', site, groundY: heights.getHeightAt(site.x, site.z) });
}

/** One of the local player's buildings they may tear down, if `id` is one. */
export function ownDemolishable(id: EntityId | null) {
  if (id === null) return null;
  const building = useGameStore.getState().state.buildings.find((b) => b.id === id);
  return building && building.ownerId === LOCAL_PLAYER && isDemolishable(building.type)
    ? building
    : null;
}

/** Sends `demolish`; on success the building's selection goes with it. */
export function demolishNow(id: EntityId): boolean {
  const result = useGameStore.getState().dispatch({ type: 'demolish', buildingId: id });
  if (result.ok) useSelectionStore.getState().clear();
  return result.ok;
}

/**
 * Delete key or the panel's button on the selected building: a construction site is
 * cancelled at once; a finished building first asks for a confirm (asking again, or the
 * panel's confirm button, demolishes it).
 */
export function requestDemolish(id: EntityId | null): void {
  const building = ownDemolishable(id);
  if (!building) return;
  const selection = useSelectionStore.getState();
  if (building.status === 'construction' || selection.demolishAsked === building.id) {
    demolishNow(building.id);
  } else {
    selection.askDemolish(building.id);
  }
}
