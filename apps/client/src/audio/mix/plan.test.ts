import { describe, expect, it } from 'vitest';
import { MERGE_DB_CAP, planTick, type Wanted } from './plan';
import type { Ear } from './spatial';

const ear: Ear = { x: 0, z: 0, distance: 35, rightX: 1, rightZ: 0 };
const arrows = (count: number, x = 1): Wanted[] =>
  Array.from({ length: count }, () => ({ sound: 'arrowHit', at: { x, z: 1 } }));

describe('planTick', () => {
  it('drops what is out of earshot and keeps what has no place', () => {
    const planned = planTick(
      [
        { sound: 'bowShot', at: { x: 500, z: 0 } },
        { sound: 'unitTrained', at: null },
      ],
      ear,
    );
    expect(planned).toEqual([{ sound: 'unitTrained', gain: 1, pan: 0 }]);
  });

  it('merges one sound in one spot, a little louder, up to the cap', () => {
    const [one] = planTick(arrows(1), ear);
    const four = planTick(arrows(4), ear);
    expect(four).toHaveLength(1);
    expect(four[0]?.gain).toBeCloseTo((one?.gain ?? 0) * 10 ** (4 / 20));
    expect(planTick(arrows(200), ear)[0]?.gain).toBeCloseTo(10 ** (MERGE_DB_CAP / 20));
    expect(planTick([...arrows(2), ...arrows(2, 14)], ear)).toHaveLength(2);
  });

  it('puts the important first', () => {
    const planned = planTick([...arrows(1), { sound: 'collapseStone', at: { x: 1, z: 1 } }], ear);
    expect(planned.map((p) => p.sound)).toEqual(['collapseStone', 'arrowHit']);
  });

  it('does not make a massacre louder when the sound says so (deaths)', () => {
    const deaths: Wanted[] = Array.from({ length: 50 }, () => ({
      sound: 'deathHuman',
      at: { x: 0, z: 0 },
    }));
    expect(planTick(deaths, ear)).toHaveLength(1);
    expect(planTick(deaths, ear)[0]?.gain).toBeCloseTo(
      planTick(deaths.slice(0, 1), ear)[0]?.gain ?? 0,
    );
  });
});
