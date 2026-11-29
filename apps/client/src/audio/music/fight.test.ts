import { MUSIC } from '@roe/game-data';
import type { SimEvent, Teams } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { createFightMeter, ownHits } from './fight';

const rules = MUSIC.fight;

/** Feeds `perSecond` hits a second from `from` to `to` (ms); says when a big fight was on. */
function fight(
  meter: ReturnType<typeof createFightMeter>,
  perSecond: number,
  from: number,
  to: number,
) {
  const on: number[] = [];
  for (let now = from; now < to; now += 1000) {
    meter.note(perSecond, now);
    if (meter.isBigFight(now)) on.push(now);
  }
  return on;
}

describe('own hits', () => {
  const teams: Teams = { me: 1, foe: 2, other: 3 };
  const hit = (attackerOwner: string, targetOwner: string, source = 'blade') =>
    ({ kind: 'hit', attackerOwner, targetOwner, source }) as unknown as SimEvent;

  it('counts hits dealt to and taken from enemies, not others’ fights or burning', () => {
    const events = [
      hit('me', 'foe'),
      hit('foe', 'me'),
      hit('foe', 'other'),
      hit('foe', 'me', 'burn'),
    ];
    expect(ownHits(events, 'me', teams)).toBe(2);
  });
});

describe('fight meter', () => {
  it('ignores a skirmish, however long', () => {
    expect(fight(createFightMeter(rules), 3, 0, 60_000)).toEqual([]);
  });

  it('ignores a short burst', () => {
    const meter = createFightMeter(rules);
    meter.note(rules.heavyHits, 0);
    expect(meter.isBigFight(0)).toBe(false);
    expect(meter.isBigFight(rules.windowMs + 1000)).toBe(false);
  });

  it('starts on heavy fighting that lasts and ends well after the last hit', () => {
    const meter = createFightMeter(rules);
    const on = fight(meter, 15, 0, 20_000);
    expect(on[0]).toBeGreaterThanOrEqual(rules.startAfterMs);
    expect(on.at(-1)).toBe(19_000);
    expect(meter.isBigFight(19_000 + rules.endAfterMs - 1)).toBe(true);
    expect(meter.isBigFight(19_000 + rules.endAfterMs)).toBe(false);
  });
});
