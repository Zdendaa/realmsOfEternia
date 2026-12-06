import { SHRINE_ISLES_MAP, SKIRMISH_MAP } from '@roe/game-data';
import { startSlotsOf, type MapDefinition, type Vec2 } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { mapPreviewPixels, PREVIEW_SIZE, previewPoint } from './mapPreview';

const WATER_RED = 58;

/** Whether the preview pixel at world point `p` is water. */
const waterAt = (map: MapDefinition, pixels: Uint8ClampedArray, p: Vec2) => {
  const { x, z } = previewPoint(map, p);
  return pixels[(Math.floor(z) * PREVIEW_SIZE + Math.floor(x)) * 4] === WATER_RED;
};

const waterShare = (pixels: Uint8ClampedArray) => {
  let water = 0;
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i] === WATER_RED) water++;
  return water / (PREVIEW_SIZE * PREVIEW_SIZE);
};

describe('map preview', () => {
  it('shows Shrine Isles: land at the hub and the starts, water in the moat and the bays', () => {
    const map = SHRINE_ISLES_MAP;
    const pixels = mapPreviewPixels(map);
    expect(pixels).toHaveLength(PREVIEW_SIZE * PREVIEW_SIZE * 4);
    expect(waterAt(map, pixels, { x: 0, z: 0 })).toBe(false);
    for (const slot of startSlotsOf(map)) expect(waterAt(map, pixels, slot)).toBe(false);
    const sea = map.water?.sea;
    if (!sea) throw new Error('Shrine Isles has a sea');
    // The moat due north of the hub, and a bay further out on the same line.
    const moat = (sea.hubRadius + sea.moatOuter) / 2;
    expect(waterAt(map, pixels, { x: 0, z: -moat })).toBe(true);
    expect(waterAt(map, pixels, { x: 0, z: -map.size * 0.4 })).toBe(true);
    expect(waterShare(pixels)).toBeGreaterThan(0.15);
  });

  it('shows Four Corners as land with at most a few lakes', () => {
    const pixels = mapPreviewPixels(SKIRMISH_MAP);
    expect(waterShare(pixels)).toBeLessThan(0.1);
  });

  it('puts world points where the preview shows them, north up', () => {
    const map = SKIRMISH_MAP;
    const half = map.size / 2;
    expect(previewPoint(map, { x: -half, z: -half })).toEqual({ x: 0, z: 0 });
    expect(previewPoint(map, { x: 0, z: 0 })).toEqual({ x: PREVIEW_SIZE / 2, z: PREVIEW_SIZE / 2 });
  });
});
