import type { EntityId, PlayerId, Vec2 } from '@roe/shared';
import type { BuildingInstance, Rally } from '@roe/sim';
import type { PointerTarget } from './pointerTarget';

/**
 * What a click means as a rally point of `source`: an own building (serfs build or repair
 * there), a tree or rock (they harvest it), else the ground. Null clears the point (a
 * click on the building itself); undefined: nothing there to walk to.
 */
export function rallyTarget(
  source: { id: EntityId },
  target: PointerTarget,
  player: PlayerId,
  near: (x: number, z: number) => Vec2 | null,
): Rally | null | undefined {
  const building: BuildingInstance | null = target.building;
  if (building) {
    if (building.id === source.id) return null;
    const point = near(building.x, building.z);
    if (!point) return undefined;
    const own = building.ownerId === player;
    return { x: point.x, z: point.z, ...(own ? { targetId: building.id } : {}) };
  }
  const { ground } = target;
  if (!ground) return undefined;
  if (ground.resource && ground.harvestable) {
    const { x, z, id } = ground.resource;
    const point = near(x, z);
    return point ? { x: point.x, z: point.z, nodeId: id } : undefined;
  }
  const point = ground.reachable;
  return point ? { x: point.x, z: point.z } : undefined;
}
