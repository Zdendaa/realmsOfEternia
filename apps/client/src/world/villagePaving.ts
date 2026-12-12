import type { BuildingId } from '@roe/game-data';
import { fractalNoise2D, smoothstep, toFootprintLocal, type Vec2 } from '@roe/shared';
import {
  boundsAround,
  pathShape,
  polygonShape,
  type GroundMask,
  type GroundShape,
  type TexelRect,
  type YardBuilding,
} from './villageGround';

/** Buildings with a door in the middle of their front. */
const WITH_DOORSTEP: readonly BuildingId[] = [
  'townHall',
  'orcHall',
  'orcBurrow',
  'orcWarcamp',
  'orcRoost',
  'house',
  'mill',
  'bakery',
  'lumbermill',
  'barracks',
  'library',
];

/**
 * Where the village is paved: its square, a short stretch of the main streets and a
 * doorstep at each door. Stored as a strength per texel (1 paved, 0 not); the terrain
 * shader draws a stone where the strength at the stone's center is high enough, so edges
 * follow whole stones and a falling strength scatters them into the gravel. Cosmetic.
 */
export const PAVING_LOOK = {
  /** Rounded growth of the square's polygon; less than the gravel's, which frames it. */
  squareRound: 0.3,
  /** Paved width of a main street; the gravel beside it stays as a shoulder. */
  streetWidth: 2.1,
  /** Paving is whole up to `full` from the square's middle and gone at `end`. */
  street: { full: 7.5, end: 17 },
  /** Peak-to-peak noise on the fading stretch, so stones thin out in patches. */
  patchiness: 0.45,
  /** The strength goes from 1 to 0 across this distance at a shape's edge. */
  softness: 0.4,
  doorstep: {
    /** Width per footprint width, and the widest it gets. */
    widthShare: 0.5,
    maxWidth: 2.2,
    /** Below the strength of solid paving: a doorstep is laid stones without a bed. */
    strength: 0.9,
    /** How far it reaches in front of the footprint's front edge, and under it. */
    out: 1.05,
    under: 0.9,
    corner: 0.35,
    /**
     * Models whose door isn't in the middle of the front, measured from their geometry:
     * `side` moves the doorstep along local X. home_B's stairs reach the front edge
     * right of the middle, so its stones start at their foot.
     */
    byModel: { 'building_home_B.glb': { side: 0.56, under: 0.15 } },
  },
} as const;

export interface PavingShape {
  shape: GroundShape;
  /** Caps the strength, as over the distance where a street runs out; absent: no cap. */
  fade?: (x: number, z: number) => number;
}

export const squarePaving = (corners: readonly Vec2[]): PavingShape => ({
  shape: polygonShape(corners, PAVING_LOOK.squareRound),
});

/** A main street, paved near `center` (the square's middle) and breaking up beyond it. */
export function streetPaving(path: readonly Vec2[], center: Vec2, seed: number): PavingShape {
  const { full, end } = PAVING_LOOK.street;
  return {
    shape: pathShape(path, () => PAVING_LOOK.streetWidth),
    fade: (x, z) => {
      const along = (Math.hypot(x - center.x, z - center.z) - full) / (end - full);
      if (along <= 0) return 1;
      if (along >= 1) return 0;
      const noise = fractalNoise2D(seed + 606, x / 1.6, z / 1.6, 2) - 0.5;
      // The noise grows from nothing, so the paving leaves the square without a step.
      return 1 - along + noise * PAVING_LOOK.patchiness * smoothstep(0, 0.35, along);
    },
  };
}

/** The stones in front of a building's door; `null` for buildings without one. */
export function doorstepPaving(building: YardBuilding): PavingShape | null {
  const { widthShare, maxWidth, out, corner, byModel, strength } = PAVING_LOOK.doorstep;
  if (!(WITH_DOORSTEP as readonly string[]).includes(building.definition.id)) return null;
  const file = building.modelPath?.split('/').pop();
  const { side, under } = Object.entries(byModel).find(([name]) => name === file)?.[1] ?? {
    side: 0,
    under: PAVING_LOOK.doorstep.under,
  };
  const { w, d } = building.footprint;
  const halfW = Math.min(w * widthShare, maxWidth) / 2;
  const centerZ = d / 2 + (out - under) / 2;
  const halfD = (out + under) / 2;
  const distance = (x: number, z: number) => {
    const local = toFootprintLocal(building, x, z);
    const qx = Math.abs(local.lx - side) - halfW + corner;
    const qz = Math.abs(local.lz - centerZ) - halfD + corner;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
    return corner - outside - Math.min(Math.max(qx, qz), 0);
  };
  const reach = Math.hypot(halfW + Math.abs(side), d / 2 + out) + PAVING_LOOK.softness;
  return {
    shape: { parts: [{ bounds: boundsAround([building], reach), distance }], wobble: 0 },
    fade: () => strength,
  };
}

/** The strength at a signed distance from the shape's edge, under its cap. */
function strengthAt(distance: number, fade: PavingShape['fade'], x: number, z: number) {
  const edge = 0.5 + distance / PAVING_LOOK.softness;
  // The cap costs noise samples, so it is only asked where it can matter.
  if (edge <= 0) return 0;
  return Math.min(1, Math.max(0, Math.min(edge, fade ? fade(x, z) : 1)));
}

/** Adds paving to the mask (the stronger of old and new wins). */
export function stampPaving(mask: GroundMask, paving: PavingShape): TexelRect | null {
  const { texels, size } = mask;
  const toIndex = (world: number) => ((world + size / 2) / size) * texels - 0.5;
  const toWorld = (index: number) => ((index + 0.5) / texels) * size - size / 2;
  const clamp = (i: number) => Math.min(texels - 1, Math.max(0, i));
  let rect: TexelRect | null = null;
  // One part at a time: the strongest of the parts' strengths is the shape's strength.
  for (const { bounds, distance } of paving.shape.parts) {
    const x0 = clamp(Math.ceil(toIndex(bounds.minX)));
    const x1 = clamp(Math.floor(toIndex(bounds.maxX)));
    const z0 = clamp(Math.ceil(toIndex(bounds.minZ)));
    const z1 = clamp(Math.floor(toIndex(bounds.maxZ)));
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const x = toWorld(ix);
        const z = toWorld(iz);
        const byte = Math.round(strengthAt(distance(x, z), paving.fade, x, z) * 255);
        const key = iz * texels + ix;
        if (byte <= (mask.paving[key] as number)) continue;
        mask.paving[key] = byte;
        if (!rect) rect = { x0: ix, x1: ix, z0: iz, z1: iz };
        else {
          rect.x0 = Math.min(rect.x0, ix);
          rect.x1 = Math.max(rect.x1, ix);
          rect.z0 = Math.min(rect.z0, iz);
          rect.z1 = Math.max(rect.z1, iz);
        }
      }
    }
  }
  return rect;
}

/** The paving strength of the nearest texel; 0 outside the mask. */
export function pavingAt(mask: GroundMask, x: number, z: number): number {
  const { texels, size, paving } = mask;
  const ix = Math.floor(((x + size / 2) / size) * texels);
  const iz = Math.floor(((z + size / 2) / size) * texels);
  if (ix < 0 || iz < 0 || ix >= texels || iz >= texels) return 0;
  return (paving[iz * texels + ix] as number) / 255;
}
