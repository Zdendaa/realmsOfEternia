import { describe, expect, it } from 'vitest';
import { slotState, techStatus } from './librarySlots';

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
