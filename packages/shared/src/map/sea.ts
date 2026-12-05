import { smoothstep, valueNoise2D } from '../noise.js';
import type { HeightField } from './terrain.js';
import type { MapDefinition, SeaDefinition } from './types.js';

/** Seed offset for the sea's shoreline noise. */
const SEA_SEED = 0x5ea0;
/** Size of one shoreline bulge, in world units. */
const SHORE_NOISE_SCALE = 16;
/** How far beyond the playable edge the bays go on (under the border mountains). */
const SEA_REACH = 10;
/** Distance from the shoreline at which the bed reaches its full depth. */
const SHELF = 5;
/**
 * Width of the band on land where the ground slopes down to the water: wide enough that
 * even the highest hills (11) reach it at a walkable slope, so a neck crossing a hill
 * stays open all the way across.
 */
const BANK_WIDTH = 24;
/** Bank height above the water at the shoreline, and its rise per unit inland. */
const BANK_RISE = 0.3;
const BANK_SLOPE = 0.2;
/**
 * `isWater` margins are given in lake-radius fractions; for the sea they count as fractions
 * of a lake this big (world units), so the same margins keep the same feel.
 */
const SEA_MARGIN_UNITS = 12;

/** A sea with what its shape needs from the map. */
export interface Sea extends SeaDefinition {
  /** Seed for the shoreline noise (from the map). */
  seed: number;
  /** Half the playable area's side: the bays end a little beyond it. */
  playableHalf: number;
}

export function resolveSea(map: MapDefinition): Sea | null {
  const sea = map.water?.sea;
  return sea ? { ...sea, seed: map.seed, playableHalf: map.size / 2 } : null;
}

/**
 * Signed distance to the sea's shoreline (approximately, in world units): positive on the
 * water, negative on land. Built from the shapes (hub, moat, bays, necks) with min and max,
 * plus value noise for the shoreline: only arithmetic and square roots, so every machine
 * gets the same bits.
 */
export function seaDistance(sea: Sea, x: number, z: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const r = Math.sqrt(x * x + z * z);
  const moat = Math.min(r - sea.hubRadius, sea.moatOuter - r);
  const bay = Math.min(sea.bayHalfWidth - Math.min(ax, az), r - sea.hubRadius);
  // Distance from the nearer diagonal (|x| = |z|).
  const neck = sea.neckHalfWidth - Math.abs(ax - az) * Math.SQRT1_2;
  const shape = Math.min(Math.max(moat, bay), -neck);
  const wobble =
    (valueNoise2D(sea.seed + SEA_SEED, x / SHORE_NOISE_SCALE, z / SHORE_NOISE_SCALE) - 0.5) *
    2 *
    sea.shoreNoise;
  const beyond = Math.max(ax, az) - sea.playableHalf - SEA_REACH;
  return Math.min(shape + wobble, -beyond);
}

/** True on the sea's water. `margin` grows it (in lake-radius fractions, see above). */
export const isSeaWater = (sea: Sea, x: number, z: number, margin = 0): boolean =>
  seaDistance(sea, x, z) > -margin * SEA_MARGIN_UNITS;

/**
 * Carves the sea into a height field: the bed drops from the shoreline to `depth` below the
 * surface within a few units, and the ground on land slopes down to just above the water.
 * Under water the bed wins over anything, the border mountains included, so foothills
 * never close a bay.
 */
export function carveSea(base: HeightField, sea: Sea | null): HeightField {
  if (!sea) return base;
  return {
    getHeightAt(x, z) {
      const height = base.getHeightAt(x, z);
      const d = seaDistance(sea, x, z);
      if (d >= 0) return Math.min(height, sea.level - sea.depth * smoothstep(0, SHELF, d));
      if (d <= -BANK_WIDTH) return height;
      const bank = sea.level + BANK_RISE - d * BANK_SLOPE;
      return Math.min(height, bank + (height - bank) * smoothstep(0, BANK_WIDTH, -d));
    },
  };
}

/** How far past the moat a neck is kept clear (into the home's land). */
const NECK_CLEAR_BEYOND = 8;

/**
 * True on one of the sea's necks, from the hub's edge to a little beyond the moat: trees
 * and rocks are kept off them, so the forest never narrows a home's only way out.
 */
export function isOnSeaNeck(sea: Sea, x: number, z: number): boolean {
  const r = Math.sqrt(x * x + z * z);
  if (r < sea.hubRadius || r > sea.moatOuter + NECK_CLEAR_BEYOND) return false;
  return Math.abs(Math.abs(x) - Math.abs(z)) * Math.SQRT1_2 < sea.neckHalfWidth;
}
