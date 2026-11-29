import { COMBAT_PRESENTATION, MUSIC } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { createFightMeter } from './fight';

const { start } = COMBAT_PRESENTATION;
const { endAfterMs } = MUSIC.fight;
const meterOf = () => createFightMeter(start, MUSIC.fight);

/** Notes one hit at each of the times (ms) and says whether a fight is on at the last. */
function hits(meter: ReturnType<typeof meterOf>, ...times: number[]) {
  let on = false;
  for (const at of times) {
    meter.note(1, at);
    on = meter.isFighting(at);
  }
  return on;
}

describe('fight meter', () => {
  it('starts on the third hit of a duel, within two seconds', () => {
    const meter = meterOf();
    expect(hits(meter, 0, 100)).toBe(false);
    expect(hits(meter, 1300)).toBe(true);
  });

  it('ignores stray hits, even regular ones', () => {
    expect(hits(meterOf(), 0, 800)).toBe(false);
    expect(hits(meterOf(), 0, 3000, 6000, 9000, 12_000, 15_000)).toBe(false);
  });

  it('ignores one burst catching a whole group at once', () => {
    const meter = meterOf();
    meter.note(12, 1000);
    expect(meter.isFighting(1000)).toBe(false);
    expect(meter.isFighting(2000)).toBe(false);
  });

  it('stays on while any hit comes, and ends a while after the last', () => {
    const meter = meterOf();
    expect(hits(meter, 0, 700, 1400)).toBe(true);
    // A lone straggler's hit keeps it on.
    expect(hits(meter, 1400 + endAfterMs - 1)).toBe(true);
    const last = 1400 + endAfterMs - 1;
    expect(meter.isFighting(last + endAfterMs - 1)).toBe(true);
    expect(meter.isFighting(last + endAfterMs)).toBe(false);
    expect(endAfterMs).toBeGreaterThanOrEqual(10_000);
    expect(endAfterMs).toBeLessThanOrEqual(15_000);
  });

  it('takes a new fight, not a stray hit, to start again', () => {
    const meter = meterOf();
    hits(meter, 0, 700, 1400);
    const over = 1400 + endAfterMs;
    expect(meter.isFighting(over)).toBe(false);
    expect(hits(meter, over + 100)).toBe(false);
    expect(hits(meter, over + 900, over + 1700)).toBe(true);
  });
});
