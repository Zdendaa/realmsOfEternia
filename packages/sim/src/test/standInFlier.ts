import { UNITS, type UnitKind } from '@roe/game-data';

/**
 * Test-only: a flier registered into the unit catalog under the id `testFlier`, for rules
 * that need one next to the real Wyvern: a fast flier with a ranged breath that can hit air.
 * Importing the module registers it for the rest of the test file.
 */
export const STAND_IN_FLIER = {
  id: 'testFlier',
  name: 'Test flier',
  description: 'A stand-in.',
  material: 'flesh',
  sight: 12,
  speed: 3,
  radius: 0.8,
  cost: {},
  maxPerPlayer: 10,
  controllable: true,
  experience: 0,
  flying: true,
  combat: {
    health: 200,
    armor: 0,
    armorClass: 'air',
    sightRange: 10,
    attack: {
      weapon: 'fire',
      kind: 'ranged',
      damage: 10,
      cooldown: 1,
      windup: 0.3,
      range: 6,
      projectileSpeed: 20,
    },
  },
} as const;
(UNITS as Record<string, unknown>).testFlier = STAND_IN_FLIER;
export const FLIER = 'testFlier' as UnitKind;
