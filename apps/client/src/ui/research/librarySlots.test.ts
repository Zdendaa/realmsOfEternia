import { describe, expect, it } from 'vitest';
import { laterTierNeeds, librarySlotsOf, slotState, techStatus } from './librarySlots';

describe('techStatus', () => {
  it('goes from locked to done', () => {
    expect(techStatus('mechanics', [], [])).toBe('locked');
    expect(techStatus('mechanics', [], ['masonry'])).toBe('available');
    expect(techStatus('mechanics', [], ['masonry', 'mechanics'])).toBe('queued');
    expect(techStatus('mechanics', ['masonry'], ['mechanics'])).toBe('researching');
    expect(techStatus('mechanics', ['masonry', 'mechanics'], [])).toBe('done');
  });
});

describe('slotState', () => {
  it('offers the next tier while an earlier one is in research', () => {
    const slot = ['towerGarrison1', 'towerGarrison2'] as const;
    expect(slotState(slot, [], ['towerGarrison1']).tech).toBe('towerGarrison2');
    expect(slotState(slot, [...slot], [])).toEqual({
      tech: 'towerGarrison2',
      have: 'towerGarrison2',
    });
  });
});

describe('laterTierNeeds', () => {
  it('names the technology of another branch a later tier asks for', () => {
    const blades = librarySlotsOf('human').find((slot) => slot[0] === 'forgedBlades1');
    expect(blades && laterTierNeeds(blades)).toEqual(['II needs Engineering']);
  });

  it('says nothing for a series that needs only its own tiers', () => {
    const clubs = librarySlotsOf('orc').find((slot) => slot[0] === 'clubs1');
    expect(clubs && laterTierNeeds(clubs)).toEqual([]);
  });
});
