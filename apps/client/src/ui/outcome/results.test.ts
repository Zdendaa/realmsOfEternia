import type { SeatSetup } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { matchDecided, resultRows, seatName, winnersOf } from './results';

const human = (player: string, slot: number, team: number, color: SeatSetup['color']) =>
  ({ player, slot, team, color, controller: { kind: 'human' } }) satisfies SeatSetup;
const computer: SeatSetup = {
  player: 'ai-2',
  slot: 2,
  team: 2,
  color: 'green',
  controller: { kind: 'ai', difficulty: 'normal', personality: 'balanced' },
};
const seats = [human('p1', 0, 1, 'blue'), human('p2', 1, 1, 'red'), computer];

describe('the result screen', () => {
  it('names seats as the local player knows them', () => {
    expect(seatName(seats, 'p1', 'p1')).toBe('You');
    expect(seatName(seats, 'p2', 'p1')).toBe('Red player');
    expect(seatName(seats, 'ai-2', 'p1')).toBe('Computer (Green)');
    expect(seatName(seats, 'p2', 'p1', { p2: 'Mira' })).toBe('Mira');
    const three = [...seats.slice(0, 2), human('p3', 2, 3, 'green')];
    expect(seatName(three, 'p2', 'p1', { p2: 'Mira', p3: 'Mira' })).toBe('Mira (Red)');
  });

  it('is final only once every seat is decided', () => {
    const outcome = { p1: { result: 'lost', at: 10 } } as const;
    expect(matchDecided(seats, { outcome, stats: {} })).toBe(false);
    expect(winnersOf(seats, { outcome, stats: {} })).toEqual([]);
  });

  it('counts an ally who gave up as part of the winning side', () => {
    const state = {
      outcome: {
        p1: { result: 'lost', at: 100, by: 'surrender' },
        p2: { result: 'won', at: 900 },
        'ai-2': { result: 'lost', at: 900 },
      },
      stats: {
        p2: { soldiersTrained: 4, enemiesKilled: 3, buildingsLost: 1, worthTraded: 0 },
      },
    } as const;
    expect(matchDecided(seats, state)).toBe(true);
    expect(winnersOf(seats, state)).toEqual(['p1', 'p2']);
    const rows = resultRows(seats, state, 'p1', { p2: 'Mira' });
    expect(rows.map((r) => r.result)).toEqual(['Surrendered', 'Won', 'Defeated']);
    expect(rows[1]).toMatchObject({ name: 'Mira', soldiersTrained: 4, at: 900 });
    expect(rows[0]?.soldiersTrained).toBe(0);
  });
});
