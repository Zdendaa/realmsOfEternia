import { lakeDistance, seaDistance, type HeightField, type Lake, type Sea } from '@roe/shared';
import { BufferAttribute, BufferGeometry } from 'three';

const RINGS = 40;
const SEGMENTS = 96;
/** Grid spacing of the sea's surface, in world units. */
const SEA_SPACING = 1.5;
/** The sea's surface reaches this far onto land (hidden by it), so it meets the shore. */
const SEA_SHORE_BAND = 3;
/** How far beyond the playable edge the sea's surface may go (its bays end under the mountains). */
const SEA_BEYOND_EDGE = 16;

/**
 * The water surface: a polar grid over each lake at its water level, and a regular grid over
 * the sea at its level; `aDepth` = water depth per vertex. One geometry, one draw call.
 */
export function buildWaterGeometry(
  lakes: readonly Lake[],
  sea: Sea | null,
  heights: HeightField,
): BufferGeometry {
  const positions: number[] = [];
  const depths: number[] = [];
  const indices: number[] = [];

  for (const lake of lakes) {
    const base = positions.length / 3;
    // Reach a bit past the widest possible shoreline; terrain hides the rest.
    const outer = lake.radius * (1 + lake.irregularity) * 1.1;
    positions.push(lake.x, lake.level, lake.z);
    depths.push(lake.level - heights.getHeightAt(lake.x, lake.z));

    for (let ring = 1; ring <= RINGS; ring++) {
      const r = (ring / RINGS) * outer;
      for (let s = 0; s < SEGMENTS; s++) {
        const angle = (s / SEGMENTS) * Math.PI * 2;
        const x = lake.x + Math.cos(angle) * r;
        const z = lake.z + Math.sin(angle) * r;
        positions.push(x, lake.level, z);
        depths.push(lakeDistance(lake, x, z) < 1.4 ? lake.level - heights.getHeightAt(x, z) : -1);
      }
    }

    const vertex = (ring: number, s: number) =>
      ring === 0 ? base : base + 1 + (ring - 1) * SEGMENTS + (s % SEGMENTS);
    for (let ring = 0; ring < RINGS; ring++) {
      for (let s = 0; s < SEGMENTS; s++) {
        // Counter-clockwise seen from above, so the surface faces up.
        if (ring === 0) {
          indices.push(vertex(0, 0), vertex(1, s + 1), vertex(1, s));
          continue;
        }
        indices.push(vertex(ring, s), vertex(ring, s + 1), vertex(ring + 1, s));
        indices.push(vertex(ring, s + 1), vertex(ring + 1, s + 1), vertex(ring + 1, s));
      }
    }
  }

  if (sea) addSeaSurface(sea, heights, positions, depths, indices);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('aDepth', new BufferAttribute(new Float32Array(depths), 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Appends the sea's surface: grid cells with any corner on water or within the shore band
 * (the rest of the map is skipped), vertices shared between cells.
 */
function addSeaSurface(
  sea: Sea,
  heights: HeightField,
  positions: number[],
  depths: number[],
  indices: number[],
): void {
  const half = sea.playableHalf + SEA_BEYOND_EDGE;
  const steps = Math.ceil((2 * half) / SEA_SPACING);
  const side = steps + 1;
  const at = (i: number) => -half + i * SEA_SPACING;
  // Which grid points lie on or near the water, and each one's vertex once it is used.
  const near = new Uint8Array(side * side);
  for (let row = 0; row < side; row++) {
    for (let col = 0; col < side; col++) {
      near[row * side + col] = seaDistance(sea, at(col), at(row)) > -SEA_SHORE_BAND ? 1 : 0;
    }
  }
  const vertex = new Int32Array(side * side).fill(-1);
  const vertexAt = (col: number, row: number) => {
    const i = row * side + col;
    let v = vertex[i] as number;
    if (v < 0) {
      const x = at(col);
      const z = at(row);
      v = positions.length / 3;
      positions.push(x, sea.level, z);
      depths.push(sea.level - heights.getHeightAt(x, z));
      vertex[i] = v;
    }
    return v;
  };
  for (let row = 0; row < steps; row++) {
    for (let col = 0; col < steps; col++) {
      const i = row * side + col;
      if (!(near[i] || near[i + 1] || near[i + side] || near[i + side + 1])) continue;
      const a = vertexAt(col, row);
      const b = vertexAt(col + 1, row);
      const c = vertexAt(col, row + 1);
      const d = vertexAt(col + 1, row + 1);
      // Counter-clockwise seen from above (+Z is "down" the screen), so the surface faces up.
      indices.push(a, c, b, b, c, d);
    }
  }
}
