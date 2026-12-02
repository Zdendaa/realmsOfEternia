import { clampToPlayableArea, type MapDefinition, type PlayerId, type Vec2 } from '@roe/shared';
import { nearestWalkablePoint, type NavGrid } from '@roe/sim';

/** How far (nav cells) an order looks for walkable ground: across a lake or a rock field. */
export const ORDER_SNAP_RADIUS = 40;

/**
 * Where units ordered to (x, z) end up: the point when walkable, else the nearest walkable
 * spot; a point outside the playable area counts as its nearest edge point. The result is
 * what gets sent to the sim, which then pathfinds to exactly that spot. Null only when no
 * walkable ground is within `ORDER_SNAP_RADIUS` cells.
 */
export function snapOrderPoint(
  map: MapDefinition,
  nav: NavGrid,
  passer: PlayerId,
  x: number,
  z: number,
): Vec2 | null {
  const inside = clampToPlayableArea(map, x, z);
  return nearestWalkablePoint(nav, inside.x, inside.z, passer, ORDER_SNAP_RADIUS);
}
