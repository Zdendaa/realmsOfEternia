import { createRng, dmath, randomRange } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { hashData } from '../save/hash.js';

/** Angles and offsets of the sizes the world uses, and some far larger. */
function samples(count: number) {
  const rng = createRng(1);
  return Array.from({ length: count }, (_, i) => {
    const reach = [1, 10, 500, 100_000][i % 4] ?? 1;
    return [randomRange(rng, -reach, reach), randomRange(rng, -reach, reach)] as const;
  });
}

const all = (x: number, y: number) =>
  [dmath.sin(x), dmath.cos(x), dmath.atan2(y, x), dmath.hypot(x, y)] as const;

describe('dmath', () => {
  it('computes exactly these bits, in this engine as in every other', () => {
    const values = samples(20_000).map(([x, y]) => all(x, y));
    expect(hashData(values)).toBe('f20183da584ca');
  });

  it('is as accurate as the built-in functions, to the last bit or two', () => {
    for (const [x, y] of samples(20_000)) {
      const built = [Math.sin(x), Math.cos(x), Math.atan2(y, x), Math.hypot(x, y)];
      all(x, y).forEach((value, i) => {
        const expected = built[i] ?? NaN;
        const slack = 4 * Number.EPSILON * Math.max(Math.abs(expected), 1e-3);
        expect(Math.abs(value - expected)).toBeLessThanOrEqual(slack);
      });
    }
  });

  it('keeps atan2 signs and zeros', () => {
    for (const y of [0, -0, 1, -1]) {
      for (const x of [0, -0, 1, -1]) {
        expect(Object.is(dmath.atan2(y, x), Math.atan2(y, x)), `${y}, ${x}`).toBe(true);
      }
    }
  });
});
