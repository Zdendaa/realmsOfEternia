import { NEUTRAL_UNITS, UNITS } from '@roe/game-data';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import type { UnitInstance } from '../state/units.js';

/**
 * Whether the unit's owner can select and order it: soldiers, siege engines and heroes
 * (workers take no orders). The neutral monsters (camp orcs, skeletons, the dragon) are
 * not trainable and not commandable while they belong to nobody or to the monsters, but a
 * player who owns one (the dev spawn menu's "Mine") commands it like any unit.
 */
export const takesOrders = (unit: Pick<UnitInstance, 'type' | 'ownerId'>): boolean =>
  UNITS[unit.type].controllable ||
  (NEUTRAL_UNITS.includes(unit.type) && unit.ownerId !== null && unit.ownerId !== MONSTER_PLAYER);
