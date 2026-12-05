import { SHRINE_ISLES_MAP, SKIRMISH_MAP } from '@roe/game-data';
import { createBaseHeightField, createHeightField, createWaterMap, seaDistance } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { buildWaterGeometry } from './waterGeometry';

const waterOf = (map: typeof SKIRMISH_MAP | typeof SHRINE_ISLES_MAP) => {
  const heights = createHeightField(map);
  return { heights, water: createWaterMap(map, createBaseHeightField(map)) };
};

describe('water surface', () => {
  it('is only the lakes on a map without a sea', () => {
    const { heights, water } = waterOf(SKIRMISH_MAP);
    const geometry = buildWaterGeometry(water.lakes, water.sea, heights);
    // Each lake: a center and 40 rings of 96 vertices.
    expect(geometry.getAttribute('position').count).toBe(4 * (1 + 40 * 96));
  });

  it('covers the sea at its level, without spreading over the land', () => {
    const { heights, water } = waterOf(SHRINE_ISLES_MAP);
    const sea = water.sea;
    if (!sea) throw new Error('Shrine Isles has a sea');
    const started = performance.now();
    const geometry = buildWaterGeometry(water.lakes, sea, heights);
    const ms = performance.now() - started;
    const positions = geometry.getAttribute('position');
    const depths = geometry.getAttribute('aDepth');
    expect(positions.count).toBeGreaterThan(5000);
    expect(positions.count).toBeLessThan(40000);
    let wet = 0;
    for (let i = 0; i < positions.count; i++) {
      expect(positions.getY(i)).toBeCloseTo(sea.level, 5);
      // Every vertex is on the water or within a cell of the shore band.
      expect(seaDistance(sea, positions.getX(i), positions.getZ(i))).toBeGreaterThan(-6);
      if (depths.getX(i) > 0) wet++;
    }
    expect(wet / positions.count).toBeGreaterThan(0.6);
    console.info(`[bench] sea surface: ${positions.count} vertices in ${ms.toFixed(0)} ms`);
  });
});
