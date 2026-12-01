import { HEXAGON_PACK } from '../assets/hexagonPack.js';
import type { BuildingId } from '../buildings/definitions.js';
import type { PropId } from './definitions.js';

/**
 * One prop beside a building, in the building's local space (world units, entrance toward
 * +Z). It must lie inside the building's footprint, where units never walk, and leave the
 * door clear (both checked by tests).
 */
export interface PropSlot {
  prop: PropId;
  x: number;
  z: number;
  /** Height above the ground, for a prop stacked on another. */
  y?: number;
  /** Degrees around Y. */
  turn?: number;
  /** Uniform scale from model units; absent: the pack's world scale. */
  scale?: number;
}

/** The props of one building: one of these sets, picked by its id. */
export type PropSets = readonly (readonly PropSlot[])[];

export interface BuildingPropsDefinition {
  sets: PropSets;
  /** Sets for a model variant whose free space differs, by model file name. */
  byModel?: Readonly<Record<string, PropSets>>;
}

/** Scale of the small props beside houses and the like, a little under the pack's. */
const SMALL = HEXAGON_PACK.worldScale * 0.9;

const at = (
  prop: PropId,
  x: number,
  z: number,
  extra: Omit<PropSlot, 'prop' | 'x' | 'z'> = {},
): PropSlot => ({ prop, x, z, scale: SMALL, ...extra });

/**
 * What stands around each kind of building: fixed slots in the free space its model leaves
 * inside its footprint (measured from the geometry). Cosmetic: they appear with the
 * finished building and disappear with it. Buildings not listed have none.
 */
export const BUILDING_PROPS: Partial<Record<BuildingId, BuildingPropsDefinition>> = {
  // home_A leaves the two front corners, beside its door.
  house: {
    sets: [
      [at('barrel', -1.3, 1.8), at('crateSmall', 1.35, 1.82, { turn: 20 })],
      [
        at('bucketWater', -1.35, 1.85),
        at('sack', 1.25, 1.8, { turn: 40 }),
        at('sack', 1.22, 1.78, { y: 0.19, turn: -15 }),
      ],
      [at('crateBig', 1.27, 1.74, { turn: 8 }), at('barrel', -1.3, 1.8)],
    ],
    // home_B has its stairs front right; the space left of them is free.
    byModel: {
      'building_home_B.glb': [
        [at('barrel', -1.33, 1.5), at('barrel', -0.58, 1.84)],
        [
          at('crateBig', -1.27, 1.55, { turn: 8 }),
          at('sack', -0.45, 1.8, { turn: 60 }),
          at('sack', -0.47, 1.78, { y: 0.19, turn: 5 }),
        ],
        [at('bucketWater', -0.7, 1.8), at('barrel', -1.33, 1.5)],
      ],
    },
  },
  market: {
    sets: [
      [
        at('pallet', -3.15, 2.45, { scale: 3.2 }),
        at('crateBig', -3.15, 2.45, { y: 0.26, turn: 12, scale: 3.2 }),
        at('sack', -2.2, 2.6, { turn: 75 }),
        at('crateLong', 2.9, 2.5, { turn: 4, scale: 3.4 }),
        at('sack', 1.8, 2.65, { turn: -65 }),
      ],
    ],
  },
  mill: {
    sets: [
      [
        at('sack', -2.15, 1.55, { turn: 15 }),
        at('sack', -1.5, 1.6, { turn: -30 }),
        at('sack', -1.85, 1.55, { y: 0.2, turn: 75 }),
        at('sack', 2.05, 1.5, { turn: 70 }),
      ],
    ],
  },
  bakery: {
    sets: [
      [
        at('sack', -2.25, 2.1, { turn: 20 }),
        at('sack', -1.6, 2.1, { turn: -40 }),
        at('sack', -1.95, 2.1, { y: 0.2, turn: 80 }),
        at('barrel', 2.25, 2.05),
      ],
    ],
  },
  // The model has its own logs; a stack by the front corner and one behind.
  lumbermill: {
    sets: [
      [
        at('lumber', -1.85, 2.5, { scale: 2.4 }),
        at('lumber', 1.2, -2.55, { turn: 180, scale: 2.4 }),
      ],
    ],
  },
  quarry: {
    sets: [
      [at('stone', -1.75, 2.15, { turn: 10, scale: 2.5 }), at('stone', 1.8, 2.15, { scale: 2.1 })],
    ],
  },
  // The barracks leaves only a narrow strip along its front; a rack of swords is part of
  // its model. (The pack's separate weapon rack is an empty frame that reads like a fence.)
  barracks: {
    sets: [
      [
        at('bucketArrows', 1.85, 3.16),
        at('crateSmall', 2.55, 3.16, { turn: 6, scale: 3.4 }),
        at('barrel', -2.55, 3.14, { scale: 3.1 }),
      ],
    ],
  },
  archeryRange: {
    sets: [
      [
        at('target', 2.55, 2.75, { turn: -25 }),
        at('target', 1.3, 3.0, { turn: -8 }),
        at('bucketArrows', 2.95, 1.9),
        at('crateSmall', 3.05, 1.2, { turn: -12 }),
      ],
    ],
  },
};
