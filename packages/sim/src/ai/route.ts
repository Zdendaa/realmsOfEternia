import { AI_RULES } from '@roe/game-data';
import type { Vec2 } from '@roe/shared';
import type { NavGrid } from '../nav/navGrid.js';
import { HUB_ZONE, NO_ZONE, zoneAt, type SeaRoutes } from '../nav/zones.js';
import { within } from './strength.js';

/**
 * The legs of a long march from `from` to `to`: through the corners of an inner square
 * (`innerShare` of the map's size from the middle), then to the target. It keeps scouts
 * and armies off the edges, where the deposits and their guards lie, and out of the
 * middle. Opposite corners are reached around a third one. Short ways go straight.
 */
export function marchLegs(from: Vec2, to: Vec2, mapSize: number): Vec2[] {
  const target = { x: to.x, z: to.z };
  if (within(from, to, AI_RULES.directMarch)) return [target];
  const half = Math.round(mapSize * AI_RULES.innerShare);
  const corner = (p: Vec2) => ({ x: p.x < 0 ? -half : half, z: p.z < 0 ? -half : half });
  const first = corner(from);
  const last = corner(to);
  const legs = [first];
  if (first.x !== last.x && first.z !== last.z) legs.push({ x: first.x, z: last.z });
  if (first.x !== last.x || first.z !== last.z) legs.push(last);
  return [...legs, target];
}

/**
 * On a sea map, the legs of a march between different land: over the middle of its own
 * neck (when it starts in a home), then of the target's neck (when that lies in a home),
 * then to the target; within one home, straight there. Null on a map without a sea, or
 * where a point lies off the land, so that `marchLegs` decides.
 */
export function seaMarchLegs(
  routes: SeaRoutes | null,
  grid: NavGrid,
  from: Vec2,
  to: Vec2,
): Vec2[] | null {
  if (!routes) return null;
  const a = zoneAt(routes, grid, from);
  const b = zoneAt(routes, grid, to);
  if (a === NO_ZONE || b === NO_ZONE) return null;
  const target = { x: to.x, z: to.z };
  if (a === b) return [target];
  const neck = (zone: number) => {
    const gate = zone === HUB_ZONE ? undefined : routes.gates.get(zone);
    return gate ? [{ x: gate.at.x, z: gate.at.z }] : [];
  };
  return [...neck(a), ...neck(b), target];
}
