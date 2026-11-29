import { describe, expect, it } from 'vitest';
import { ticksToPlay } from './pace';

describe('ticksToPlay', () => {
  it('plays every tick at normal speed, only the newest when behind or sped up', () => {
    expect(ticksToPlay([1], 1)).toEqual([1]);
    expect(ticksToPlay([1, 2], 1)).toEqual([1, 2]);
    expect(ticksToPlay([1, 2, 3], 1)).toEqual([3]);
    expect(ticksToPlay([1, 2], 4)).toEqual([2]);
  });

  it('silences the world at the top speed', () => {
    expect(ticksToPlay([1], 16)).toEqual([]);
  });
});
