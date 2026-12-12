import { describe, expect, it } from 'vitest';
import { factionOf } from '../factions/seats.js';
import { isAnyHall, isBuildingRole, isUnitRole, roleBuilding, roleUnit } from './roles.js';

describe('roles for the computer players', () => {
  it('turn a role into the faction’s own id', () => {
    expect(roleBuilding('human', 'hall')).toBe('townHall');
    expect(roleBuilding('human', 'housing')).toBe('house');
    expect(roleBuilding('human', 'market')).toBe('market');
    expect(roleUnit('human', 'serf')).toBe('serf');
    expect(roleUnit('human', 'ranged')).toBe('archer');
  });

  it('recognise a role’s id, and any faction’s hall', () => {
    expect(isBuildingRole('human', 'hall', 'townHall')).toBe(true);
    expect(isBuildingRole('human', 'hall', 'house')).toBe(false);
    expect(isUnitRole('human', 'siegeRanged', 'catapult')).toBe(true);
    expect(isUnitRole('human', 'siegeRanged', 'ram')).toBe(false);
    expect(isAnyHall('townHall')).toBe(true);
    expect(isAnyHall('barracks')).toBe(false);
  });

  it('play Human until a seat can say otherwise', () => {
    expect(factionOf({ teams: {} }, 'anyone')).toBe('human');
  });
});
