import { fractalNoise2D, smoothstep } from '../noise.js';
import { createRng, randomRange, type Rng } from '../random.js';
import {
  createBaseHeightField,
  createHeightField,
  isInSettlementArea,
  type HeightField,
} from './terrain.js';
import { createWaterMap } from './water.js';
import type { Decoration, DecorationKind, DecorationRule, MapDefinition } from './types.js';
import { dmath } from '../dmath.js';

/** Distance kept free on both sides of the playable-area edge. */
const EDGE_MARGIN = 3;
/** Seed offset so the forest mask is independent of the hill noise. */
const FOREST_SEED_OFFSET = 0x5f0e57;
/** Border forest density outside the forest mask (it is dense everywhere). */
const BORDER_BASE_DENSITY = 0.45;
/** Relative mountain height where the treeline starts and where trees stop. */
const TREELINE_START = 0.75;
const TREELINE_END = 0.95;
/** Keep trees and rocks off the shoreline (in lake-radius fractions). */
const WATER_MARGIN = 0.08;

/**
 * How much forest the map wants at (x, z), 0–1: the noise mask that clusters forest trees.
 * Exported for cosmetic layers that follow the forests (e.g. the forest floor's color).
 */
export function forestMask(map: MapDefinition, x: number, z: number): number {
  const { scale, threshold } = map.forest;
  const mask = fractalNoise2D(map.seed + FOREST_SEED_OFFSET, x / scale, z / scale, 3);
  return smoothstep(threshold, threshold + 0.1, mask);
}

/** Uniform grid for fast "is anything within minSpacing?" checks. */
function createSpacingGrid(spacing: number) {
  const cells = new Map<string, { x: number; z: number }[]>();
  const key = (cx: number, cz: number) => `${cx},${cz}`;

  return {
    isFree(x: number, z: number): boolean {
      const cx = Math.floor(x / spacing);
      const cz = Math.floor(z / spacing);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (const p of cells.get(key(cx + dx, cz + dz)) ?? []) {
            if (dmath.hypot(p.x - x, p.z - z) < spacing) return false;
          }
        }
      }
      return true;
    },
    add(x: number, z: number): void {
      const k = key(Math.floor(x / spacing), Math.floor(z / spacing));
      const cell = cells.get(k);
      if (cell) cell.push({ x, z });
      else cells.set(k, [{ x, z }]);
    },
  };
}

/** Cell size of the body grid: about the largest body radius. */
const BODY_CELL = 4;

/**
 * Placed trees and rocks with the radius of their drawn body, so a decoration of one kind
 * keeps clear of every one of the other kind (a rock never inside a tree).
 */
function createBodyGrid(bodies: Readonly<Record<DecorationKind, number>>) {
  const cells = new Map<string, { x: number; z: number; radius: number; kind: DecorationKind }[]>();
  const key = (cx: number, cz: number) => `${cx},${cz}`;
  const largest = Math.max(bodies.tree, bodies.rock) * MAX_DECORATION_SCALE;

  return {
    /** Whether a `kind` decoration of body `radius` at (x, z) touches no other kind. */
    isClear(kind: DecorationKind, x: number, z: number, radius: number): boolean {
      const reach = Math.ceil((radius + largest) / BODY_CELL);
      const cx = Math.floor(x / BODY_CELL);
      const cz = Math.floor(z / BODY_CELL);
      for (let dx = -reach; dx <= reach; dx++) {
        for (let dz = -reach; dz <= reach; dz++) {
          for (const p of cells.get(key(cx + dx, cz + dz)) ?? []) {
            if (p.kind !== kind && dmath.hypot(p.x - x, p.z - z) < p.radius + radius) return false;
          }
        }
      }
      return true;
    },
    add(d: Decoration): void {
      const k = key(Math.floor(d.x / BODY_CELL), Math.floor(d.z / BODY_CELL));
      const body = { x: d.x, z: d.z, radius: bodies[d.kind] * d.scale, kind: d.kind };
      const cell = cells.get(k);
      if (cell) cell.push(body);
      else cells.set(k, [body]);
    },
  };
}

/** Upper bound of any decoration scale, for the body grid's search reach. */
const MAX_DECORATION_SCALE = 2;

/** Half-size of the square a rule samples candidate points from. */
function samplingHalfSize(map: MapDefinition, rule: DecorationRule): number {
  const playableHalf = map.size / 2;
  return rule.placement === 'border'
    ? playableHalf + map.border.width - EDGE_MARGIN
    : playableHalf - EDGE_MARGIN;
}

/** Probability (0–1) that a candidate point is kept. */
function placementChance(
  map: MapDefinition,
  rule: DecorationRule,
  x: number,
  y: number,
  z: number,
) {
  switch (rule.placement) {
    case 'scatter':
      return isInSettlementArea(map, x, z) ? 0 : 1;
    case 'forest':
      return isInSettlementArea(map, x, z)
        ? 0
        : Math.max(map.forest.strayChance, forestMask(map, x, z));
    case 'border': {
      const inRing = Math.max(Math.abs(x), Math.abs(z)) > map.size / 2 + EDGE_MARGIN;
      if (!inRing) return 0;
      const density = BORDER_BASE_DENSITY + (1 - BORDER_BASE_DENSITY) * forestMask(map, x, z);
      const altitude = y / map.border.mountainHeight;
      return density * (1 - smoothstep(TREELINE_START, TREELINE_END, altitude));
    }
  }
}

function tryPlace(
  map: MapDefinition,
  rule: DecorationRule,
  rng: Rng,
  heights: HeightField,
  half: number,
): Decoration | null {
  const x = randomRange(rng, -half, half);
  const z = randomRange(rng, -half, half);
  const y = heights.getHeightAt(x, z);
  if (rng() >= placementChance(map, rule, x, y, z)) return null;
  return { id: -1, kind: rule.kind, x, y, z, rotation: 0, scale: 0 };
}

export interface ScatterOptions {
  /** Terrain to place decorations on. Defaults to the map's unmodified height field. */
  heights?: HeightField;
  /** Return true where nothing may be placed (buildings, roads...). */
  isBlocked?: (x: number, z: number) => boolean;
  /**
   * Radius of each kind's drawn body at scale 1. A tree and a rock never come closer than
   * their two bodies (each checked at its rule's largest scale before its own scale is
   * drawn, so the random sequence, and with it every forest, stays the same). Default: no
   * check between kinds.
   */
  bodies?: Readonly<Record<DecorationKind, number>>;
}

/**
 * Deterministically places decorations across a map.
 * Identical input always yields identical output, so the server and all clients agree.
 */
export function scatterDecorations(map: MapDefinition, options: ScatterOptions = {}): Decoration[] {
  const rng = createRng(map.seed);
  const heights = options.heights ?? createHeightField(map);
  const isBlocked = options.isBlocked ?? (() => false);
  const bodies = createBodyGrid(options.bodies ?? { tree: 0, rock: 0 });
  const bodyOf = (kind: DecorationKind, scale: number) => (options.bodies?.[kind] ?? 0) * scale;
  const water = createWaterMap(map, createBaseHeightField(map));
  const groves = map.groves ?? [];
  // Groves are clearings: the scattered rules leave them to their own trees or rocks.
  const inGrove = (x: number, z: number) =>
    groves.some((g) => dmath.hypot(x - g.x, z - g.z) < g.radius + g.minSpacing);
  const result: Decoration[] = [];

  for (const rule of map.decorations) {
    const grid = createSpacingGrid(rule.minSpacing);
    const half = samplingHalfSize(map, rule);
    const maxAttempts = rule.count * 30;
    let placed = 0;

    for (let attempt = 0; attempt < maxAttempts && placed < rule.count; attempt++) {
      const candidate = tryPlace(map, rule, rng, heights, half);
      if (!candidate || isBlocked(candidate.x, candidate.z)) continue;
      if (inGrove(candidate.x, candidate.z)) continue;
      if (water.isWater(candidate.x, candidate.z, WATER_MARGIN)) continue;
      if (!grid.isFree(candidate.x, candidate.z)) continue;
      const largest = bodyOf(rule.kind, rule.maxScale);
      if (!bodies.isClear(rule.kind, candidate.x, candidate.z, largest)) continue;

      grid.add(candidate.x, candidate.z);
      candidate.id = result.length;
      candidate.rotation = randomRange(rng, 0, Math.PI * 2);
      candidate.scale = randomRange(rng, rule.minScale, rule.maxScale);
      bodies.add(candidate);
      result.push(candidate);
      placed++;
    }
  }

  for (const grove of groves) {
    const grid = createSpacingGrid(grove.minSpacing);
    const reach = grove.radius + grove.minSpacing;
    for (const d of result) {
      if (dmath.hypot(d.x - grove.x, d.z - grove.z) <= reach) grid.add(d.x, d.z);
    }
    let placed = 0;
    for (let attempt = 0; attempt < grove.count * 40 && placed < grove.count; attempt++) {
      const x = grove.x + randomRange(rng, -grove.radius, grove.radius);
      const z = grove.z + randomRange(rng, -grove.radius, grove.radius);
      if (dmath.hypot(x - grove.x, z - grove.z) > grove.radius || isBlocked(x, z)) continue;
      if (water.isWater(x, z, WATER_MARGIN) || !grid.isFree(x, z)) continue;
      if (!bodies.isClear(grove.kind, x, z, bodyOf(grove.kind, grove.maxScale))) continue;
      grid.add(x, z);
      const decoration: Decoration = {
        id: result.length,
        kind: grove.kind,
        x,
        y: heights.getHeightAt(x, z),
        z,
        rotation: randomRange(rng, 0, Math.PI * 2),
        scale: randomRange(rng, grove.minScale, grove.maxScale),
      };
      bodies.add(decoration);
      result.push(decoration);
      placed++;
    }
  }

  return result;
}
