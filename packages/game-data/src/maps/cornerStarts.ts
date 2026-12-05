import type {
  CampDefinition,
  DepositDefinition,
  GroveDefinition,
  StartSlotDefinition,
  Vec2,
} from '@roe/shared';
import { toSlotPoint, type QuarterTurns } from '@roe/shared';

/**
 * What every start in a corner of a 320 map gets (Four Corners, Shrine Isles): the slot
 * with its heroes, and its own ore, camps, groves and quarries, all in the village's
 * coordinates, so each start gets exactly the same.
 */

/** A start in a corner, the village turned to face the middle of the map. */
const corner = (x: number, z: number, quarterTurns: QuarterTurns) => ({
  x,
  z,
  quarterTurns,
  heroes: [
    { hero: 'commander', x: 1.9, z: 1.2 },
    { hero: 'archmage', x: 4, z: -0.9 },
  ],
});

/**
 * The four corners, clockwise from the north-west. Two players take opposite ones
 * (slots 0 and 1).
 */
export const CORNER_SLOTS = [
  corner(-100, -100, 0),
  corner(100, 100, 2),
  corner(100, -100, 3),
  corner(-100, 100, 1),
] as const satisfies readonly StartSlotDefinition[];

/** Each start's own ore, in the village's coordinates: along the two map edges. */
const HOME_IRON: Vec2 = { x: 48, z: 4 };
const HOME_GOLD: Vec2 = { x: 4, z: 48 };

export const homeDeposits: DepositDefinition[] = CORNER_SLOTS.flatMap((slot) => [
  { kind: 'iron', ...toSlotPoint(slot, HOME_IRON), radius: 3, amount: 600 },
  { kind: 'gold', ...toSlotPoint(slot, HOME_GOLD), radius: 3, amount: 400 },
]);

export const homeCamps: CampDefinition[] = CORNER_SLOTS.flatMap((slot) => [
  {
    ...toSlotPoint(slot, HOME_IRON),
    units: [
      { unit: 'skeletonWarrior', count: 4 },
      { unit: 'skeletonMinion', count: 3 },
      { unit: 'skeletonArcher', count: 2 },
    ],
  },
  {
    ...toSlotPoint(slot, HOME_GOLD),
    units: [
      { unit: 'skeletonWarrior', count: 6 },
      { unit: 'skeletonMinion', count: 4 },
      { unit: 'skeletonArcher', count: 3 },
    ],
  },
]);

/**
 * Each start's own wood and stone, the same for everyone (in the village's coordinates):
 * two groves behind and beside the village and a quarry on its other side.
 */
const HOME_GROVES = [
  { kind: 'tree', x: -18, z: -38, radius: 11, count: 60 },
  { kind: 'tree', x: -40, z: 13, radius: 10, count: 50 },
  { kind: 'rock', x: 31, z: -22, radius: 7, count: 10 },
] as const;

/** A quarry's rocks: the same sizes and spacing as the home quarry's. */
export const ROCKS = { kind: 'rock', minScale: 0.8, maxScale: 1.4, minSpacing: 2.6 } as const;

export const homeGroves: GroveDefinition[] = CORNER_SLOTS.flatMap((slot) =>
  HOME_GROVES.map((grove) => ({
    ...grove,
    ...toSlotPoint(slot, grove),
    minScale: grove.kind === 'tree' ? 0.5 : 0.8,
    maxScale: grove.kind === 'tree' ? 0.9 : 1.4,
    minSpacing: grove.kind === 'tree' ? 1.7 : 2.6,
  })),
);

/**
 * Each start's outer quarries (in the village's coordinates), for when the home quarry is
 * used up: either side of the road to the middle, about 56 from the Town Hall (inside the
 * computer players' gathering reach), at least 18 from the guarded iron and gold and
 * beyond the Defensive wall.
 */
const OUTER_QUARRIES = [
  { x: 44, z: 28, radius: 6, count: 10 },
  { x: 28, z: 44, radius: 6, count: 10 },
] as const;

export const outerQuarries: GroveDefinition[] = CORNER_SLOTS.flatMap((slot) =>
  OUTER_QUARRIES.map((quarry) => ({ ...ROCKS, ...quarry, ...toSlotPoint(slot, quarry) })),
);

/**
 * The middle's guards: one big camp standing around the Shrine (a ring just outside its
 * walls), as far from every start, within reach of the ore in the middle.
 */
export const SHRINE_CAMP: CampDefinition = {
  x: 0,
  z: 0,
  ring: 5.5,
  units: [
    { unit: 'skeletonWarrior', count: 10 },
    { unit: 'skeletonMinion', count: 8 },
    { unit: 'skeletonArcher', count: 6 },
  ],
};
