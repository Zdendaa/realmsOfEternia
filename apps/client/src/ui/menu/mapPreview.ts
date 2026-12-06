import { createBaseHeightField, createWaterMap, type MapDefinition, type Vec2 } from '@roe/shared';

/** Edge of a map preview in pixels. */
export const PREVIEW_SIZE = 96;

/** Water as on the minimap; land from lowland green to pale hilltops. */
const WATER = [58, 111, 134] as const;
const LOW = [86, 118, 60] as const;
const HIGH = [158, 156, 112] as const;

/**
 * A small picture of `map`'s playable area, north up like the minimap: water, and land
 * shaded by its natural height. RGBA, `size` × `size`. Made from the map's data alone
 * (about 9,000 samples of its terrain and water), without making a world.
 */
export function mapPreviewPixels(
  map: MapDefinition,
  size = PREVIEW_SIZE,
): Uint8ClampedArray<ArrayBuffer> {
  const base = createBaseHeightField(map);
  const water = createWaterMap(map, base);
  const pixels = new Uint8ClampedArray(size * size * 4);
  const hills = Math.max(1, map.terrain.hillHeight);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const { x, z } = worldAt(map, column + 0.5, row + 0.5, size);
      let color: readonly number[];
      if (water.isWater(x, z)) color = WATER;
      else {
        const t = Math.min(1, Math.max(0, base.getHeightAt(x, z) / hills));
        color = LOW.map((low, i) => low + ((HIGH[i] as number) - low) * t);
      }
      const at = (row * size + column) * 4;
      pixels[at] = color[0] as number;
      pixels[at + 1] = color[1] as number;
      pixels[at + 2] = color[2] as number;
      pixels[at + 3] = 255;
    }
  }
  return pixels;
}

/** The world point under preview pixel (`column`, `row`). */
const worldAt = (map: MapDefinition, column: number, row: number, size: number): Vec2 => ({
  x: (column / size - 0.5) * map.size,
  z: (row / size - 0.5) * map.size,
});

/** Where world point `p` lies on a preview of `size` pixels. */
export const previewPoint = (map: MapDefinition, p: Vec2, size = PREVIEW_SIZE): Vec2 => ({
  x: (p.x / map.size + 0.5) * size,
  z: (p.z / map.size + 0.5) * size,
});
