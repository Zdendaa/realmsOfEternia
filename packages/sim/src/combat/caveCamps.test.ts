/**
 * The orcs of The Deep: where they stand and how hard they are to beat, by the same method
 * as the skeleton camps (`heroes/heroBalance.test.ts`): the starting heroes and soldiers
 * attack-move together and cast whenever it is worth it, each fight from nine directions.
 * The army sets out from the first start's Town Hall square, so it walks into the cave
 * through its ramp, past whatever else lives there.
 */
import { SKIRMISH_SETTLEMENT, THE_DEEP_MAP, UNITS } from '@roe/game-data';
import { caveZoneAt, resolveCave, toSlotPoint, type Vec2 } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { MONSTER_PLAYER } from './hostility.js';
import { createInitialState } from '../state/gameState.js';
import { APPROACHES, skirmish, type Army } from '../test/skirmish.js';
import { report } from '../test/bench.js';
import { createWorld } from '../world/createWorld.js';

/** The orcs alone: the fights below are not about the dragon (it has its own balance tests). */
const caveWithoutLair = Object.fromEntries(
  Object.entries(THE_DEEP_MAP.cave).filter(([key]) => key !== 'lair'),
) as unknown as typeof THE_DEEP_MAP.cave;
const ORCS_ONLY = { ...THE_DEEP_MAP, cave: caveWithoutLair };
const cave = resolveCave(THE_DEEP_MAP);
if (!cave) throw new Error('The Deep has no cave');
const square = toSlotPoint(THE_DEEP_MAP.startSlots[0] as never, { x: 3, z: 0.5 });
/** The camps on the cave floor: two over iron, two over gold, and the dragon's chamber. */
const CAMPS = {
  iron: { x: -2, z: -26 },
  gold: { x: -26, z: -2 },
  lair: { x: -19, z: 19 },
} as const satisfies Record<string, Vec2>;

function wins(name: keyof typeof CAMPS, army: Army): number {
  const runs = APPROACHES.map((aside) =>
    skirmish(ORCS_ONLY, { camp: CAMPS[name] }, army, aside, 300, 0, {
      settlement: SKIRMISH_SETTLEMENT,
      armyAt: square,
    }),
  );
  const won = runs.filter((r) => r.cleared).length;
  const left = runs.reduce((sum, r) => sum + r.soldiersLeft, 0) / runs.length;
  report(`${name} with ${JSON.stringify(army)}: won ${won}/9, soldiers left ${left.toFixed(1)}`);
  return won;
}

describe('the orc camps of The Deep', () => {
  const world = createWorld(THE_DEEP_MAP, SKIRMISH_SETTLEMENT);
  const orcs = createInitialState(world).units.filter((u) => u.ownerId === MONSTER_PLAYER);
  const insideCave = orcs.filter((u) => UNITS[u.type].id.startsWith('orc'));

  it('stand on the cave floor, around each deposit and in the dragon’s chamber', () => {
    expect(insideCave.length).toBe(10 * 2 + 12 * 2 + 9);
    for (const orc of insideCave) expect(caveZoneAt(cave, orc.x, orc.z)).toBe('floor');
    for (const deposit of THE_DEEP_MAP.deposits.filter(
      (d) => caveZoneAt(cave, d.x, d.z) === 'floor',
    )) {
      const guards = insideCave.filter((u) => Math.hypot(u.x - deposit.x, u.z - deposit.z) < 6);
      expect(guards.length).toBeGreaterThanOrEqual(10);
    }
  });

  it('leave the starts’ own camps as they were', () => {
    // 66 skeletons guard the starts' ore, and the one sleeping dragon is not an orc.
    expect(orcs.filter((u) => u.type.startsWith('skeleton')).length).toBe(3 * (9 + 13));
    expect(orcs.filter((u) => u.type === 'dragon')).toHaveLength(1);
  });

  it('are too much for the heroes alone, and fall to them with about ten soldiers', () => {
    expect(wins('iron', {})).toBe(0);
    expect(wins('gold', {})).toBe(0);
    expect(wins('iron', { swordsman: 5, archer: 5 })).toBeGreaterThanOrEqual(8);
    expect(wins('gold', { swordsman: 5, archer: 5 })).toBeGreaterThanOrEqual(8);
  }, 300_000);

  it('guard the dragon’s chamber better: it takes a big army', () => {
    expect(wins('lair', { swordsman: 5, archer: 5 })).toBe(0);
    expect(wins('lair', { swordsman: 10, archer: 8 })).toBeGreaterThanOrEqual(8);
  }, 300_000);
});
