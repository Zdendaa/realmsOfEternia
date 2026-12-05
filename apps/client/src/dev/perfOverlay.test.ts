import { describe, expect, it } from 'vitest';
import { percentile95 } from './perfOverlay';

describe('percentile95', () => {
  it('is the frame time 95 % of frames stay under', () => {
    const frames = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile95(frames)).toBe(96);
    expect(percentile95([7])).toBe(7);
    expect(percentile95([])).toBe(0);
  });
});
