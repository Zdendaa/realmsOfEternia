import type { BuildingDefinition } from '@roe/game-data';
import {
  entrancePoint,
  fractalNoise2D,
  smoothstep,
  toFootprintLocal,
  type Bounds2D,
  type PlacedFootprint,
  type Vec2,
} from '@roe/shared';

/**
 * The village ground (paths, the square and building yards) as one signed distance field:
 * positive inside the gravel, negative on grass, in world units. The terrain shader cuts a
 * crisp edge and a rim out of it, and the grass reads the same field, so everything on the
 * ground agrees. Cosmetic: the simulation keeps its own `paths` and `pathWidth`.
 */
export const GROUND_LOOK = {
  texelsPerUnit: 4,
  /** Distances are stored clamped to ±this. */
  maxDistance: 2,
  /** Drawn widths. `road` is the simulation's path width, kept for roads leaving the village. */
  width: { main: 3, road: 2.2, lane: 1.7 },
  /** Main streets narrow to the road width between these distances from the square. */
  taper: { from: 15, to: 28 },
  /** Rounding of the square's corners. */
  squareRound: 0.7,
  yard: {
    /** How far a yard reaches past the footprint at the sides and back, and in front. */
    margin: 0.3,
    apron: 1.2,
    corner: 1.3,
    /** Radius of the patch at the door of a building without a yard, per footprint side. */
    doorstep: 0.34,
  },
  /** Peak-to-peak noise that keeps edges from looking ruled. */
  wobble: { path: 0.22, square: 0.16, yard: 0.55 },
  /** Shapes closer than this melt into each other, with rounded inner corners. */
  blend: 0.9,
} as const;

/** A piece of one shape: its signed distance, and where it can be above -maxDistance. */
export interface GroundPart {
  bounds: Bounds2D;
  distance: (x: number, z: number) => number;
}

/** One shape (a whole path, the square, a yard): the plain union of its parts. */
export interface GroundShape {
  parts: readonly GroundPart[];
  /** Peak-to-peak edge noise. */
  wobble: number;
}

const grow = (b: Bounds2D, by: number): Bounds2D => ({
  minX: b.minX - by,
  maxX: b.maxX + by,
  minZ: b.minZ - by,
  maxZ: b.maxZ + by,
});

export function boundsAround(points: readonly Vec2[], margin: number): Bounds2D {
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  return grow(
    {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    },
    margin,
  );
}

function segmentDistance(a: Vec2, b: Vec2, x: number, z: number) {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const lengthSq = abx * abx + abz * abz;
  const t =
    lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * abx + (z - a.z) * abz) / lengthSq));
  return { distance: Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)), t };
}

/** A path with rounded ends whose width may change along it. */
export function pathShape(path: readonly Vec2[], widthAt: (point: Vec2) => number): GroundShape {
  const parts = path.slice(1).map((b, i): GroundPart => {
    const a = path[i] as Vec2;
    const halfA = widthAt(a) / 2;
    const halfB = widthAt(b) / 2;
    return {
      bounds: boundsAround([a, b], Math.max(halfA, halfB) + GROUND_LOOK.maxDistance),
      distance: (x, z) => {
        const { distance, t } = segmentDistance(a, b, x, z);
        return halfA + (halfB - halfA) * t - distance;
      },
    };
  });
  return { parts, wobble: GROUND_LOOK.wobble.path };
}

/** The width of a main street at a point: full near the square, a plain road far from it. */
export function mainStreetWidth(center: Vec2) {
  const { width, taper } = GROUND_LOOK;
  return (p: Vec2) =>
    width.main +
    (width.road - width.main) *
      smoothstep(taper.from, taper.to, Math.hypot(p.x - center.x, p.z - center.z));
}

/** A filled polygon grown by `round`, which also rounds its corners. */
export function polygonShape(
  corners: readonly Vec2[],
  round: number = GROUND_LOOK.squareRound,
): GroundShape {
  const distance = (x: number, z: number) => {
    let edge = Infinity;
    let inside = false;
    for (let i = 0; i < corners.length; i++) {
      const a = corners[i] as Vec2;
      const b = corners[(i + 1) % corners.length] as Vec2;
      edge = Math.min(edge, segmentDistance(a, b, x, z).distance);
      if (a.z > z !== b.z > z && x < a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x)) {
        inside = !inside;
      }
    }
    return (inside ? edge : -edge) + round;
  };
  return {
    parts: [{ bounds: boundsAround(corners, round + GROUND_LOOK.maxDistance), distance }],
    wobble: GROUND_LOOK.wobble.square,
  };
}

export type YardBuilding = PlacedFootprint & {
  definition: Pick<BuildingDefinition, 'id' | 'yard'>;
  /** The model it is drawn with, where that decides where its door is. */
  modelPath?: string;
};

/**
 * The gravel a building stands on. With a `yard` (Hexagon models stand straight on the
 * grass): a rounded rectangle a little larger than the footprint, reaching further out in
 * front of the entrance. Without one (their own plates): a small patch at the door.
 * Fields have none.
 */
export function yardShape(building: YardBuilding): GroundShape | null {
  if (building.definition.id === 'field') return null;
  const { margin, apron, corner, doorstep } = GROUND_LOOK.yard;
  const { w, d } = building.footprint;
  const reach = GROUND_LOOK.maxDistance;

  if (!building.definition.yard) {
    const door = entrancePoint(building, 0.8);
    const radius = Math.min(w, d) * doorstep;
    return {
      parts: [
        {
          bounds: boundsAround([door], radius + reach),
          distance: (x, z) => radius - Math.hypot(x - door.x, z - door.z),
        },
      ],
      wobble: GROUND_LOOK.wobble.yard,
    };
  }

  const halfW = w / 2 + margin;
  const back = -d / 2 - margin;
  const front = d / 2 + margin + apron;
  const centerZ = (back + front) / 2;
  const halfD = (front - back) / 2;
  const radius = Math.min(corner, halfW, halfD);
  const distance = (x: number, z: number) => {
    const local = toFootprintLocal(building, x, z);
    const qx = Math.abs(local.lx) - halfW + radius;
    const qz = Math.abs(local.lz - centerZ) - halfD + radius;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
    return radius - outside - Math.min(Math.max(qx, qz), 0);
  };
  return {
    parts: [{ bounds: boundsAround([building], Math.hypot(halfW, front) + reach), distance }],
    wobble: GROUND_LOOK.wobble.yard,
  };
}

/** The signed distance of one shape at a point, without edge noise. */
export function shapeDistance(shape: GroundShape, x: number, z: number): number {
  let best = -Infinity;
  for (const part of shape.parts) best = Math.max(best, part.distance(x, z));
  return best;
}

/** A union that fills the notch where two edges meet, and leaves far points alone. */
export function blendUnion(a: number, b: number): number {
  const k = GROUND_LOOK.blend;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  // Only near the edges: otherwise many shapes nearby would add up to phantom gravel.
  return Math.max(a, b) + ((h * h * k) / 4) * smoothstep(-0.6, -0.2, Math.min(a, b));
}

/** Inclusive texel range changed by a stamp. */
export interface TexelRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** The village ground over the playable area, one byte per texel and layer. */
export interface GroundMask {
  /** Texels per side. */
  texels: number;
  /** Side of the covered square in world units, centered on the origin. */
  size: number;
  /** The gravel's distance field (0.5 = on the edge). */
  data: Uint8Array<ArrayBuffer>;
  /** How strongly each spot is paved (see `villagePaving`). */
  paving: Uint8Array<ArrayBuffer>;
  seed: number;
}

export function createGroundMask(size: number, seed: number): GroundMask {
  const texels = size * GROUND_LOOK.texelsPerUnit;
  const layer = () => new Uint8Array(texels * texels);
  return { texels, size, seed, data: layer(), paving: layer() };
}

export const copyGroundMask = (mask: GroundMask): GroundMask => ({
  ...mask,
  data: mask.data.slice(),
  paving: mask.paving.slice(),
});

const decode = (byte: number) => (byte / 255 - 0.5) * 2 * GROUND_LOOK.maxDistance;
const encode = (distance: number) =>
  Math.round(Math.min(1, Math.max(0, distance / (2 * GROUND_LOOK.maxDistance) + 0.5)) * 255);

/** World coordinate of a texel's center. */
const texelCenter = (mask: GroundMask, index: number) =>
  ((index + 0.5) / mask.texels) * mask.size - mask.size / 2;

/** Adds a shape to the mask; only texels near it are touched. */
export function stampShape(mask: GroundMask, shape: GroundShape): TexelRect | null {
  const { texels, size } = mask;
  const max = GROUND_LOOK.maxDistance;
  const toIndex = (world: number) => ((world + size / 2) / size) * texels - 0.5;
  const clamp = (i: number) => Math.min(texels - 1, Math.max(0, i));
  // The union of the shape's own parts first, so a path's segments don't blend into bumps.
  const own = new Map<number, number>();
  for (const { bounds, distance } of shape.parts) {
    const x0 = clamp(Math.ceil(toIndex(bounds.minX)));
    const x1 = clamp(Math.floor(toIndex(bounds.maxX)));
    const z0 = clamp(Math.ceil(toIndex(bounds.minZ)));
    const z1 = clamp(Math.floor(toIndex(bounds.maxZ)));
    for (let iz = z0; iz <= z1; iz++) {
      const z = texelCenter(mask, iz);
      for (let ix = x0; ix <= x1; ix++) {
        const d = distance(texelCenter(mask, ix), z);
        if (d <= -max) continue;
        const key = iz * texels + ix;
        if (d > (own.get(key) ?? -Infinity)) own.set(key, d);
      }
    }
  }

  let rect: TexelRect | null = null;
  for (const [key, plain] of own) {
    const ix = key % texels;
    const iz = (key - ix) / texels;
    let d = plain;
    // Noise only where it can move the visible edge or its rim.
    if (Math.abs(d) < 1) {
      const x = texelCenter(mask, ix);
      const z = texelCenter(mask, iz);
      d += (fractalNoise2D(mask.seed + 505, x / 1.8, z / 1.8, 2) - 0.5) * shape.wobble;
    }
    const before = mask.data[key] as number;
    const after = encode(before === 0 ? d : blendUnion(decode(before), d));
    if (after <= before) continue;
    mask.data[key] = after;
    if (!rect) rect = { x0: ix, x1: ix, z0: iz, z1: iz };
    else {
      rect.x0 = Math.min(rect.x0, ix);
      rect.x1 = Math.max(rect.x1, ix);
      rect.z0 = Math.min(rect.z0, iz);
      rect.z1 = Math.max(rect.z1, iz);
    }
  }
  return rect;
}

/** The signed distance at a world point (bilinear); -maxDistance outside the mask. */
export function groundDistanceAt(mask: GroundMask, x: number, z: number): number {
  const { texels, size, data } = mask;
  const u = ((x + size / 2) / size) * texels - 0.5;
  const v = ((z + size / 2) / size) * texels - 0.5;
  if (u < 0 || v < 0 || u > texels - 1 || v > texels - 1) return -GROUND_LOOK.maxDistance;
  const ix = Math.min(texels - 2, Math.floor(u));
  const iz = Math.min(texels - 2, Math.floor(v));
  const fx = u - ix;
  const fz = v - iz;
  const at = (dx: number, dz: number) => data[(iz + dz) * texels + ix + dx] as number;
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * fx;
  const bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * fx;
  return decode(top + (bottom - top) * fz);
}
