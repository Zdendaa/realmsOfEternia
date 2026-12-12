import { CAVE_RULES } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { countdownSeconds, omenFill, omenNews, omenShows, SHAKE, shakeAmount } from './omen';

const asleep = (noise: number, stir = 0) => ({
  noise,
  trembling: noise >= CAVE_RULES.tremble,
  dragon: { mode: 'asleep' as const, stir },
});
const awake = { mode: 'awake' as const, target: 'a', since: 0, quietSince: null };

describe('the omen of the cave', () => {
  it('fills the meter up to the wake level', () => {
    expect(omenFill(0)).toBe(0);
    expect(omenFill(CAVE_RULES.wake / 2)).toBe(0.5);
    expect(omenFill(CAVE_RULES.wake * 3)).toBe(1);
  });

  it('counts the countdown down in whole seconds, only while the dragon stirs', () => {
    expect(countdownSeconds(asleep(2000, 0))).toBeNull();
    expect(countdownSeconds(asleep(2000, 1))).toBe(15);
    expect(countdownSeconds(asleep(2000, 100))).toBe(5);
    expect(countdownSeconds(asleep(2000, 149))).toBe(1);
    expect(countdownSeconds({ dragon: awake })).toBeNull();
  });

  it('shows the meter once there is noise or the dragon is out, not in a quiet cave', () => {
    expect(omenShows(asleep(0))).toBe(false);
    expect(omenShows(asleep(5))).toBe(true);
    expect(omenShows({ noise: 0, dragon: awake })).toBe(true);
    expect(omenShows({ noise: 0, dragon: { mode: 'slain', by: null, at: 1 } })).toBe(false);
  });

  it('shakes the camera faintly while it trembles, harder while it stirs, near an awake dragon', () => {
    expect(shakeAmount(asleep(CAVE_RULES.tremble - 1), null)).toBe(0);
    const faint = shakeAmount(asleep(CAVE_RULES.tremble), null);
    const stronger = shakeAmount(asleep(CAVE_RULES.wake - 1), null);
    expect(faint).toBeCloseTo(SHAKE.tremorMin);
    expect(stronger).toBeGreaterThan(faint);
    expect(shakeAmount(asleep(CAVE_RULES.wake, 5), null)).toBe(SHAKE.stirring);
    expect(shakeAmount({ noise: 0, dragon: awake }, 0)).toBe(SHAKE.dragon);
    expect(shakeAmount({ noise: 0, dragon: awake }, SHAKE.dragonReach)).toBe(0);
    expect(shakeAmount({ noise: 0, dragon: awake }, null)).toBe(0);
    expect(shakeAmount({ noise: 9999, dragon: { mode: 'slain', by: null, at: 1 } }, 0)).toBe(0);
  });

  it('words what changed', () => {
    expect(omenNews(asleep(100), asleep(700))).toBe('The ground trembles');
    expect(omenNews(asleep(900), { ...asleep(900), dragon: awake })).toBe('The dragon wakes!');
    expect(
      omenNews(
        { trembling: false, dragon: awake },
        { trembling: false, dragon: { mode: 'returning' } },
      ),
    ).toBe('The dragon turns back');
    expect(omenNews({ trembling: false, dragon: { mode: 'returning' } }, asleep(0))).toBe(
      'The dragon sleeps again',
    );
    expect(omenNews(asleep(900), asleep(901))).toBeNull();
  });
});
