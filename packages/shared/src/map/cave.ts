import { smoothstep, valueNoise2D } from '../noise.js';
import type { HeightField } from './terrain.js';
import type { CaveDefinition, MapDefinition } from './types.js';

/** Seed offset for the floor's undulation. */
const CAVE_SEED = 0xca7e;
/** Size of one undulation of the floor, in world units. */
const FLOOR_NOISE_SCALE = 8;
/** Beyond an entrance's walls, this much of the open ground still counts as its throat. */
const THROAT_MARGIN = 3;
/** And this much past the mouth where the ramp reaches the open ground. */
const MOUTH_MARGIN = 4;

/** One entrance with its direction worked out. */
export interface CaveWay {
  /** Unit direction from the center, and the unit direction across it. */
  ux: number;
  uz: number;
  nx: number;
  nz: number;
  width: number;
}

/** A cave with what its shape needs from the map. */
export interface Cave extends CaveDefinition {
  /** Seed for the floor's undulation (from the map). */
  seed: number;
  ways: readonly CaveWay[];
  /** Distance from the center to where the ramps reach the open ground. */
  mouthDistance: number;
  /** Radius of the massif: its floor, flat top and flank together. */
  massifRadius: number;
}

export function resolveCave(map: MapDefinition): Cave | null {
  const cave = map.cave;
  if (!cave) return null;
  return {
    ...cave,
    seed: map.seed,
    ways: cave.entrances.map(({ dx, dz, width }) => {
      const length = Math.sqrt(dx * dx + dz * dz);
      const ux = dx / length;
      const uz = dz / length;
      return { ux, uz, nx: -uz, nz: ux, width };
    }),
    mouthDistance: cave.radius + cave.rampLength,
    massifRadius: cave.radius + cave.plateau + cave.flank,
  };
}

/** How far from the center anything of the cave reaches (a quick reject for the rest). */
const reachOf = (cave: Cave): number => {
  const widest = Math.max(0, ...cave.ways.map((w) => w.width));
  const side = widest / 2 + cave.wallBand;
  return Math.max(
    cave.massifRadius,
    Math.sqrt(cave.mouthDistance * cave.mouthDistance + side * side),
  );
};

interface Opening {
  /** Distance inside the open ground (positive on the floor and ramps, negative in rock). */
  d: number;
  /** Which entrance's ramp, or -1 for the floor. */
  way: number;
  /** Distance along that ramp. */
  t: number;
}

/** The open ground (floor and ramps) the point is nearest to being in. */
function openingAt(cave: Cave, dx: number, dz: number, r: number): Opening {
  let best: Opening = { d: cave.radius - r, way: -1, t: 0 };
  cave.ways.forEach((way, i) => {
    const t = dx * way.ux + dz * way.uz;
    const s = Math.abs(dx * way.nx + dz * way.nz);
    const d = Math.min(way.width / 2 - s, cave.mouthDistance - t, t);
    if (d > best.d) best = { d, way: i, t };
  });
  return best;
}

/**
 * Digs the cave into a height field. A massif rises above the natural ground (flat on top,
 * with flanks too steep to walk), the floor lies far below it, and each entrance's ramp
 * climbs from the floor to the natural ground at its mouth over `rampLength`: gently
 * enough to walk. Cliffs of `wallBand` join the open ground to the rock. A map without a
 * cave gets its field back unchanged. Arithmetic and square roots only, so every machine
 * gets the same bits.
 */
export function carveCave(base: HeightField, cave: Cave | null): HeightField {
  if (!cave) return base;
  const reach = reachOf(cave);
  const mouthHeights = cave.ways.map((way) =>
    base.getHeightAt(cave.x + way.ux * cave.mouthDistance, cave.z + way.uz * cave.mouthDistance),
  );
  const topStart = cave.radius + cave.plateau;
  return {
    getHeightAt(x, z) {
      const natural = base.getHeightAt(x, z);
      const dx = x - cave.x;
      const dz = z - cave.z;
      const r = Math.sqrt(dx * dx + dz * dz);
      if (r > reach) return natural;

      const surface = natural + cave.rise * (1 - smoothstep(topStart, topStart + cave.flank, r));
      const open = openingAt(cave, dx, dz, r);
      // The floor's level here, and how much of the undulation it keeps.
      let level = cave.floor;
      let rough = 1;
      if (open.way >= 0) {
        const along = smoothstep(cave.radius, cave.mouthDistance, open.t);
        level = cave.floor + ((mouthHeights[open.way] as number) - cave.floor) * along;
        rough = 1 - along;
      }
      level +=
        (valueNoise2D(cave.seed + CAVE_SEED, x / FLOOR_NOISE_SCALE, z / FLOOR_NOISE_SCALE) - 0.5) *
        2 *
        cave.roughness *
        rough;
      if (open.d >= 0) return Math.min(surface, level);
      return Math.min(surface, level + (surface - level) * smoothstep(0, cave.wallBand, -open.d));
    },
  };
}

/**
 * What kind of cave ground a point is: `floor` (the flat basin: only buildings that say
 * they may stand in a cave), `throat` (an entrance's ramp, with a margin: nothing may be
 * built, so nobody can wall the cave shut), `rock` (the massif above: nothing may be built)
 * or null (open ground outside the cave).
 */
export type CaveZone = 'floor' | 'throat' | 'rock';

export function caveZoneAt(cave: Cave, x: number, z: number): CaveZone | null {
  const dx = x - cave.x;
  const dz = z - cave.z;
  const r = Math.sqrt(dx * dx + dz * dz);
  if (r <= cave.radius) return 'floor';
  for (const way of cave.ways) {
    const t = dx * way.ux + dz * way.uz;
    if (t <= 0 || t > cave.mouthDistance + MOUTH_MARGIN) continue;
    const s = Math.abs(dx * way.nx + dz * way.nz);
    if (s <= way.width / 2 + THROAT_MARGIN) return 'throat';
  }
  return r <= cave.massifRadius ? 'rock' : null;
}

/**
 * How dark the ground is, 0 (daylight) to 1 (deep cave): the floor is dark, the cliffs
 * and each ramp grow lighter toward the way out. For the picture only.
 */
export function caveGloom(cave: Cave, x: number, z: number): number {
  const dx = x - cave.x;
  const dz = z - cave.z;
  const r = Math.sqrt(dx * dx + dz * dz);
  if (r > reachOf(cave)) return 0;
  const open = openingAt(cave, dx, dz, r);
  const inside = smoothstep(-cave.wallBand, 0, open.d);
  if (open.way < 0) return inside;
  return inside * (1 - smoothstep(cave.radius, cave.mouthDistance, open.t));
}
