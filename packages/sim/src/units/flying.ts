import { caveZoneAt, type Vec2 } from '@roe/shared';
import { hitsAir, isFlying, type AttackDefinition } from '@roe/game-data';
import type { SimContext } from '../context/simContext.js';
import type { UnitInstance } from '../state/units.js';

/**
 * The rules of fliers (`UnitDefinition.flying`) that the rest of the simulation asks about.
 * Height is cosmetic: a flier is a unit with its own movement (a straight line over
 * everything) and its own targeting rules (who can hit it).
 */

export const isFlier = (unit: Pick<UnitInstance, 'type'>): boolean => isFlying(unit.type);

/** Whether `attack` can hit `target`: anything on the ground, a flier only with an air attack. */
export const canHit = (
  attack: Pick<AttackDefinition, 'air' | 'kind'>,
  target: Pick<UnitInstance, 'type'>,
) => !isFlier(target) || hitsAir(attack);

/** Where a flier may not go: inside a cave (its floor and its throats); the mountain is open sky. */
export function barredFromCave(ctx: SimContext, x: number, z: number): boolean {
  const cave = ctx.world.cave;
  if (!cave) return false;
  const zone = caveZoneAt(cave, x, z);
  return zone === 'floor' || zone === 'throat';
}

/** `goal` kept inside the map (a flier ignores walls but not the edge of the world). */
export function clampToMap(ctx: SimContext, goal: Vec2): Vec2 {
  const { nav } = ctx;
  const margin = 0.5;
  const minX = nav.originX + margin;
  const minZ = nav.originZ + margin;
  const maxX = nav.originX + nav.cols - margin;
  const maxZ = nav.originZ + nav.rows - margin;
  return {
    x: Math.min(maxX, Math.max(minX, goal.x)),
    z: Math.min(maxZ, Math.max(minZ, goal.z)),
  };
}
