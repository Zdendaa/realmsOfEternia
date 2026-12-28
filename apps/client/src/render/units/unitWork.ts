import { productionOf } from '@roe/game-data';
import type { Decoration, EntityId } from '@roe/shared';
import type { BuildingInstance, UnitInstance } from '@roe/sim';
import type { UnitWork } from './renderedUnits';

/** What a unit's work looks like, shared by the renderer and the work sounds. */

/**
 * Where a villager's looping animation starts, in seconds, so that neighbours don't
 * move in step. The work sounds use it to strike with the tool.
 */
export const PHASE_SECONDS_PER_ID = 0.37;
export const animationPhase = (id: EntityId, loopSeconds: number) =>
  (id * PHASE_SECONDS_PER_ID) % loopSeconds;

/**
 * Builders and repairers hammer; gatherers and workers at a node chop trees and pick at
 * rocks; farmers sow and reap. No worker ever hammers, or it would pass for a serf: at
 * its building a stonecutter goes on picking and a woodcutter works with bare hands (the
 * sowing clip).
 */
export function workOf(
  unit: UnitInstance,
  decorations: readonly Decoration[],
  buildings: ReadonlyMap<EntityId, BuildingInstance>,
): UnitWork {
  const task = unit.task;
  if (task.kind === 'gather') return decorations[task.nodeId]?.kind === 'rock' ? 'mine' : 'chop';
  if (task.kind !== 'work') return 'build';
  switch (task.phase) {
    case 'working':
      return decorations[task.target]?.kind === 'rock' ? 'mine' : 'chop';
    case 'sowing':
      return 'sow';
    case 'harvesting':
      return 'reap';
    default: {
      const building = buildings.get(task.buildingId);
      const production = building ? productionOf(building.type) : undefined;
      return production?.kind === 'harvest' && production.node === 'rock' ? 'mine' : 'sow';
    }
  }
}

/** Millers and bakers process inside their building, so they aren't drawn meanwhile. */
export function isInside(unit: UnitInstance, buildings: ReadonlyMap<EntityId, BuildingInstance>) {
  if (unit.task.kind !== 'work' || unit.task.phase !== 'processing') return false;
  const building = buildings.get(unit.task.buildingId);
  return building ? productionOf(building.type)?.kind === 'process' : false;
}
