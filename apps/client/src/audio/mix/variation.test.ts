import { describe, expect, it } from 'vitest';
import { dbToGain, jitter, pickVariant } from './variation';

describe('pickVariant', () => {
  it('never repeats the last variant and reaches all the others', () => {
    for (let last = 0; last < 4; last++) {
      const seen = new Set<number>();
      for (let r = 0; r < 1; r += 0.01) seen.add(pickVariant(4, last, r));
      expect([...seen].sort()).toEqual([0, 1, 2, 3].filter((i) => i !== last));
    }
  });

  it('stays in range without a last one, and with a single variant', () => {
    expect(pickVariant(3, undefined, 0.999)).toBe(2);
    expect(pickVariant(1, 0, 0.7)).toBe(0);
  });
});

describe('jitter and gain', () => {
  it('spreads both ways around zero', () => {
    expect(jitter(0.04, 0)).toBeCloseTo(-0.04);
    expect(jitter(0.04, 0.5)).toBeCloseTo(0);
  });

  it('converts decibels', () => {
    expect(dbToGain(0)).toBe(1);
    expect(dbToGain(-20)).toBeCloseTo(0.1);
  });
});
