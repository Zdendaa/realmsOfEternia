import { describe, expect, it } from 'vitest';
import { matchFromQuery } from './matchFromQuery';
import { hasMatch } from './matchQuery';
import { DEFAULT_SKIRMISH_MAP, defaultSeats, formIssue, skirmishQuery } from './skirmishForm';

describe('hasMatch', () => {
  it('knows every skirmish map, the prototype map and saves', () => {
    expect(hasMatch('?map=skirmish&teams=1,2')).toBe(true);
    expect(hasMatch('?map=shrine-isles&teams=1,2,3,4')).toBe(true);
    expect(hasMatch('?map=prototype')).toBe(true);
    expect(hasMatch('?load=3')).toBe(true);
  });

  it('shows the menu for anything else', () => {
    expect(hasMatch('')).toBe(false);
    expect(hasMatch('?map=nowhere')).toBe(false);
  });
});

describe('skirmishQuery', () => {
  it('names the chosen map, Four Corners when none is chosen', () => {
    const seats = defaultSeats();
    expect(new URLSearchParams(skirmishQuery(seats, 7, 'shrine-isles')).get('map')).toBe(
      'shrine-isles',
    );
    expect(new URLSearchParams(skirmishQuery(seats, 7)).get('map')).toBe(DEFAULT_SKIRMISH_MAP);
    expect(hasMatch(skirmishQuery(seats, 7, 'shrine-isles'))).toBe(true);
  });
});

describe('a map with three starts', () => {
  it('is known', () => {
    expect(hasMatch('?map=the-deep&teams=1,2,3')).toBe(true);
  });

  it('asks the setup form to close a seat when there are too many', () => {
    const seats = defaultSeats().map((seat) => ({ ...seat, open: true }));
    expect(formIssue(seats, 3)).toMatch(/room for 3 players/);
    expect(formIssue(seats, 4)).toBeNull();
    expect(formIssue(seats)).toBeNull();
  });
});

describe('a match with two humans', () => {
  const query = '?map=skirmish&teams=1,2,3&humans=2';

  it('names the humans by seat and plays the first one', () => {
    const match = matchFromQuery(query);
    expect(match.setup.seats.map((s) => s.player)).toEqual(['p1', 'p2', 'ai-2']);
    expect(match.local).toBe('p1');
  });

  it('can play the second seat', () => {
    expect(matchFromQuery(`${query}&you=2`).local).toBe('p2');
  });

  it('leaves a single-human match as it was', () => {
    const match = matchFromQuery('?map=skirmish&teams=1,2&you=2');
    expect(match.setup.seats.map((s) => s.player)).toEqual(['local', 'ai-1']);
    expect(match.local).toBe('local');
  });
});

describe('neutral raids', () => {
  const seats = defaultSeats();

  it('are off unless the address asks', () => {
    expect(skirmishQuery(seats, 7)).not.toContain('waves');
    expect(matchFromQuery(skirmishQuery(seats, 7)).setup.neutralRaids).toBeUndefined();
    expect(matchFromQuery('?map=skirmish&waves=yes').setup.neutralRaids).toBeUndefined();
  });

  it('are on with ?waves=on, which the setup screen writes', () => {
    const query = skirmishQuery(seats, 7, 'skirmish', true);
    expect(query).toContain('waves=on');
    expect(matchFromQuery(query).setup.neutralRaids).toBe(true);
  });
});
