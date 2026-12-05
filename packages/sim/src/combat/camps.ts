import { isUnitKind } from '@roe/game-data';
import type { CampDefinition, EntityId, Vec2 } from '@roe/shared';
import { createUnit, type UnitInstance } from '../state/units.js';
import { formationOffsets } from '../units/orders.js';
import { MONSTER_PLAYER } from './hostility.js';

/**
 * `count` spots evenly around a square of half-size `half` (offsets from its center),
 * starting at a corner. Plain arithmetic, so every machine places them alike.
 */
export function ringOffsets(count: number, half: number): Vec2[] {
  const side = 2 * half;
  return Array.from({ length: count }, (_, i) => {
    const along = (i * 4 * side) / count;
    const edge = Math.floor(along / side);
    const t = along - edge * side - half;
    if (edge === 0) return { x: t, z: -half };
    if (edge === 1) return { x: half, z: t };
    // (0 - t: never -0, so the spots compare equal everywhere.)
    if (edge === 2) return { x: 0 - t, z: half };
    return { x: -half, z: 0 - t };
  });
}

/**
 * The guards of every camp, owned by the monsters: spread around the camp's center (or
 * around its `ring`), each
 * with its spot as `home` (leash and return point). Unknown unit kinds are skipped.
 * Returns the units and the next free entity id.
 */
export function spawnCamps(
  camps: readonly CampDefinition[],
  nextEntityId: EntityId,
): { units: UnitInstance[]; nextEntityId: EntityId } {
  const units: UnitInstance[] = [];
  let next = nextEntityId;
  for (const camp of camps) {
    const kinds = camp.units.flatMap(({ unit, count }) =>
      isUnitKind(unit) ? Array.from({ length: count }, () => unit) : [],
    );
    const offsets =
      camp.ring === undefined
        ? formationOffsets(kinds.length).map((o) => ({ x: o.x * 1.4, z: o.z * 1.4 }))
        : ringOffsets(kinds.length, camp.ring);
    kinds.forEach((kind, i) => {
      const offset = offsets[i] ?? { x: 0, z: 0 };
      const at = { x: camp.x + offset.x, z: camp.z + offset.z };
      const guard = createUnit(next++, kind, MONSTER_PLAYER, at);
      if (guard.combat) guard.combat = { ...guard.combat, home: at };
      units.push(guard);
    });
  }
  return { units, nextEntityId: next };
}
