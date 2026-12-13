import { AMBIENCE, PROTOTYPE_MAP, SHRINE_ISLES_MAP } from '@roe/game-data';
import { createHeightField, createWaterMap } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { ambienceMix, shoreDistance, weightAround, type AmbienceScene } from './mix';

const open: AmbienceScene = {
  trees: 0,
  shore: Infinity,
  buildings: 0,
  fliers: 0,
  gloom: 0,
  distance: 40,
};
const mix = (scene: Partial<AmbienceScene>) => ambienceMix({ ...open, ...scene }, AMBIENCE);

describe('ambience mix', () => {
  it('has only the meadow bed on open ground', () => {
    expect(mix({})).toEqual({ meadow: 1, forest: 0, water: 0, village: 0, wings: 0, cave: 0 });
  });

  it('grows the forest with the trees, ignoring a few', () => {
    const { from, full } = AMBIENCE.trees;
    expect(mix({ trees: from }).forest).toBe(0);
    const between = mix({ trees: (from + full) / 2 }).forest;
    expect(between).toBeGreaterThan(0);
    expect(between).toBeLessThan(1);
    expect(mix({ trees: full * 2 }).forest).toBe(1);
  });

  it('brings in water toward a shore', () => {
    const { full, silent } = AMBIENCE.shore;
    expect(mix({ shore: silent }).water).toBe(0);
    expect(mix({ shore: (full + silent) / 2 }).water).toBeCloseTo(0.5);
    expect(mix({ shore: -5 }).water).toBe(1);
  });

  it('brings in the wings with a few fliers near, one loop however many', () => {
    expect(mix({ fliers: AMBIENCE.fliers.from }).wings).toBe(0);
    expect(mix({ fliers: 1 }).wings).toBeGreaterThan(0);
    expect(mix({ fliers: AMBIENCE.fliers.full }).wings).toBe(1);
    expect(mix({ fliers: 50 }).wings).toBe(1);
  });

  it('brings in the cave drone over its dark floor only', () => {
    expect(mix({ gloom: AMBIENCE.gloom.from }).cave).toBe(0);
    expect(mix({ gloom: 1 }).cave).toBe(1);
  });

  it('softens the local layers zoomed out, never the bed', () => {
    const far = mix({
      trees: 100,
      shore: 0,
      buildings: 100,
      fliers: 100,
      gloom: 1,
      distance: AMBIENCE.zoom.far,
    });
    expect(far.meadow).toBe(1);
    for (const layer of ['forest', 'water', 'village', 'wings', 'cave'] as const) {
      expect(far[layer]).toBeCloseTo(AMBIENCE.zoom.farLevel);
    }
  });

  it('changes smoothly as the camera moves', () => {
    let previous = mix({ shore: 40 }).water;
    for (let shore = 40; shore >= 0; shore -= 0.5) {
      const { water } = mix({ shore });
      expect(Math.abs(water - previous)).toBeLessThan(0.05);
      previous = water;
    }
  });

  it('counts things less the farther they are', () => {
    const focus = { x: 0, z: 0 };
    expect(weightAround([focus], focus, 10)).toBe(1);
    expect(weightAround([{ x: 5, z: 0 }], focus, 10)).toBeCloseTo(0.75);
    expect(weightAround([{ x: 10, z: 0 }], focus, 10)).toBe(0);
  });

  it('knows how far the shore of a map’s lake is', () => {
    const water = createWaterMap(PROTOTYPE_MAP, createHeightField(PROTOTYPE_MAP));
    const [lake] = water.lakes;
    if (!lake) throw new Error('the prototype map has a lake');
    expect(shoreDistance(water, lake)).toBeLessThan(0);
    expect(shoreDistance(water, { x: 0, z: 0 })).toBeGreaterThan(AMBIENCE.shore.silent);
    expect(shoreDistance({ lakes: [], sea: null }, lake)).toBe(Infinity);
  });

  it('knows how far the shore of a map’s sea is', () => {
    const water = createWaterMap(SHRINE_ISLES_MAP, createHeightField(SHRINE_ISLES_MAP));
    // In the middle of a bay, on the hub's shore, and far inland at a start.
    expect(shoreDistance(water, { x: 0, z: -110 })).toBeLessThan(-10);
    expect(shoreDistance(water, { x: 0, z: -50 })).toBeGreaterThan(-4);
    expect(shoreDistance(water, { x: 0, z: -50 })).toBeLessThan(4);
    expect(shoreDistance(water, { x: -100, z: -100 })).toBeGreaterThan(AMBIENCE.shore.silent);
  });
});
