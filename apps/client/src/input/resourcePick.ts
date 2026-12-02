import type { Decoration } from '@roe/shared';
import type { PickShape } from '../world/resourceShapes';

export interface RayLike {
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
}

const EPSILON = 1e-9;

/**
 * Distance along the ray (≥ 0) at which it enters the vertical cylinder around (cx, cz)
 * spanning heights [bottom, top], or null when it misses.
 */
export function rayHitsCylinder(
  ray: RayLike,
  cx: number,
  cz: number,
  radius: number,
  bottom: number,
  top: number,
): number | null {
  const { origin: o, direction: d } = ray;
  const ox = o.x - cx;
  const oz = o.z - cz;
  let enter = 0;
  let exit = Infinity;

  // Inside the circle in the ground plane...
  const a = d.x * d.x + d.z * d.z;
  const c = ox * ox + oz * oz - radius * radius;
  if (a < EPSILON) {
    if (c > 0) return null; // vertical ray outside the circle
  } else {
    const b = ox * d.x + oz * d.z;
    const discriminant = b * b - a * c;
    if (discriminant < 0) return null;
    const root = Math.sqrt(discriminant);
    enter = Math.max(enter, (-b - root) / a);
    exit = Math.min(exit, (-b + root) / a);
  }
  // ...and between the two caps.
  if (Math.abs(d.y) < EPSILON) {
    if (o.y < bottom || o.y > top) return null;
  } else {
    const t0 = (bottom - o.y) / d.y;
    const t1 = (top - o.y) / d.y;
    enter = Math.max(enter, Math.min(t0, t1));
    exit = Math.min(exit, Math.max(t0, t1));
  }
  return enter <= exit ? enter : null;
}

/**
 * The tree or rock the ray hits first (nearest along the ray), given the candidates near
 * it. `groundAt` seats each shape on the terrain; `skip` drops nodes that are gone.
 */
export function pickResource(
  ray: RayLike,
  candidates: Iterable<Decoration>,
  shapeOf: (d: Decoration) => PickShape,
  groundAt: (x: number, z: number) => number,
  skip: (d: Decoration) => boolean = () => false,
): Decoration | null {
  let best: Decoration | null = null;
  let bestDistance = Infinity;
  for (const node of candidates) {
    if (skip(node)) continue;
    const ground = groundAt(node.x, node.z);
    for (const part of shapeOf(node)) {
      const t = rayHitsCylinder(
        ray,
        node.x,
        node.z,
        part.radius,
        ground + part.bottom,
        ground + part.top,
      );
      if (t !== null && (t < bestDistance || (t === bestDistance && node.id < (best?.id ?? 0)))) {
        bestDistance = t;
        best = node;
      }
    }
  }
  return best;
}
