import { describe, expect, it } from 'vitest';
import { changeSeat, defaultSeats, skirmishQuery } from './skirmishForm';

describe('the skirmish setup with factions', () => {
  it('starts everyone Human and leaves the address as it was', () => {
    const seats = defaultSeats();
    expect(seats.every((s) => s.faction === 'human')).toBe(true);
    expect(skirmishQuery(seats, 7)).not.toContain('factions');
  });

  it('names every open seat’s faction once any of them is not Human', () => {
    const seats = changeSeat(defaultSeats(), 1, { faction: 'orc' });
    const query = skirmishQuery(seats, 7);
    expect(query).toContain('factions=human,orc');
    // A closed seat is not listed.
    expect(query.match(/factions=([^&]*)/)?.[1]?.split(',')).toHaveLength(2);
  });
});
