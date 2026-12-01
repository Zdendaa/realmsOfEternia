import { describe, expect, it } from 'vitest';
import { buildPavingPattern, packPavingStones, PAVING_PATTERN } from './pavingPattern';

describe('paving pattern', () => {
  const stones = packPavingStones(7);

  it('fills every cell of the repeating tile exactly once', () => {
    const { cells } = PAVING_PATTERN;
    const used = new Array<number>(cells * cells).fill(0);
    for (const stone of stones) {
      for (let dz = 0; dz < stone.d; dz++) {
        for (let dx = 0; dx < stone.w; dx++) {
          const key = ((stone.row + dz) % cells) * cells + ((stone.col + dx) % cells);
          used[key] = (used[key] as number) + 1;
        }
      }
    }
    expect(used.every((count) => count === 1)).toBe(true);
  });

  it('mixes small stones, medium stones and slabs', () => {
    const count = (area: number) => stones.filter((s) => s.w * s.d === area).length;
    for (const area of [1, 2, 4, 6]) expect(count(area)).toBeGreaterThan(3);
  });

  it('is deterministic and points every texel of a stone at one center', () => {
    const data = buildPavingPattern(7);
    expect(buildPavingPattern(7)).toEqual(data);
    const { texels, tile } = PAVING_PATTERN;
    const centers = new Set<string>();
    const wrap = (v: number) => (((v % tile) + tile) % tile).toFixed(2);
    for (let i = 0; i < texels * texels; i++) {
      const x = (((i % texels) + 0.5) * tile) / texels + (data[i * 4 + 2] as number);
      const z = ((Math.floor(i / texels) + 0.5) * tile) / texels + (data[i * 4 + 3] as number);
      centers.add(`${wrap(x)},${wrap(z)}`);
    }
    expect(centers.size).toBe(stones.length);
  });
});
