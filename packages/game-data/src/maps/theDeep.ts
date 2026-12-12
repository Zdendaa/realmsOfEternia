import type { CaveDefinition, CampDefinition, DepositDefinition, MapDefinition } from '@roe/shared';
import {
  CORNER_SLOTS,
  homeCamps,
  homeDeposits,
  homeGroves,
  outerQuarries,
} from './cornerStarts.js';

/**
 * Three of the four corners: north-west, south-east and north-east. Two players take the
 * first two (opposite corners); the north-east start is the third's. The south-west corner
 * stays empty hills, so the map is mirrored along the line from the north-east to the
 * south-west corner: the two opposite starts are alike in every way that counts.
 */
const SLOTS = CORNER_SLOTS.slice(0, 3);

/** What `cornerStarts` lists for four starts, cut to the first three (it lists them in order). */
const firstSlots = <T>(list: readonly T[], perSlot: number): T[] =>
  list.slice(0, perSlot * SLOTS.length);

/**
 * A mountain in the middle with a cave in it: a floor 38 wide, 3 below the hills, walled in
 * by cliffs under a massif that rises 22 above them and falls away over 14 on its flank
 * (too steep to climb, so the only way in is an entrance). One ramp leads to each start,
 * 12 wide and 36 long, climbing from the floor to the open hills; the ramps run along the
 * diagonals, so each reaches its start's side of the mountain.
 */
const cave = {
  x: 0,
  z: 0,
  radius: 38,
  floor: -3,
  rise: 22,
  plateau: 6,
  flank: 14,
  wallBand: 4,
  rampLength: 36,
  roughness: 0.3,
  lair: { x: -19, z: 19 },
  entrances: [
    { dx: -1, dz: -1, width: 12 },
    { dx: 1, dz: 1, width: 12 },
    { dx: 1, dz: -1, width: 12 },
  ],
} as const satisfies CaveDefinition;

/**
 * The ore on the cave's floor, free for anyone who gets there (deposits stay infinite, so
 * the noise of digging is the only brake). Four deposits mirrored across the line from the
 * north-east to the south-west corner, like the starts: each of the two opposite starts has
 * an iron and a gold deposit 25 from its ramp's foot, and the north-east start has the
 * nearest of each pair at 29. They lie off the ramps' lines, and the south-west of the
 * floor, where no ramp comes, is left for the dragon's chamber.
 */
const caveDeposits: DepositDefinition[] = [
  { kind: 'iron', x: 26, z: 2, radius: 3, amount: 600 },
  { kind: 'iron', x: -2, z: -26, radius: 3, amount: 600 },
  { kind: 'gold', x: -26, z: -2, radius: 3, amount: 400 },
  { kind: 'gold', x: 2, z: 26, radius: 3, amount: 400 },
];

/**
 * The orcs that guard the ore and the dragon's chamber, in the cave's coordinates. Worth (by
 * the computer players' reckoning: grunt 14, thrower 9, brute 32) a little less than the
 * skeletons guarding the starts' own ore, and the lair's guard a good deal more: heroes with
 * eight to ten soldiers should take a deposit's guard, and a bigger army the lair's. The
 * dragon itself comes in a later step and sleeps in the chamber's middle, the south-west
 * of the floor, where no ramp comes.
 */
const caveCamps: CampDefinition[] = [
  ...[
    { x: 26, z: 2 },
    { x: -2, z: -26 },
  ].map(({ x, z }) => ({
    x,
    z,
    units: [
      { unit: 'orcGrunt', count: 5 },
      { unit: 'orcThrower', count: 3 },
      { unit: 'orcBrute', count: 2 },
    ],
  })),
  ...[
    { x: -26, z: -2 },
    { x: 2, z: 26 },
  ].map(({ x, z }) => ({
    x,
    z,
    units: [
      { unit: 'orcGrunt', count: 6 },
      { unit: 'orcThrower', count: 4 },
      { unit: 'orcBrute', count: 2 },
    ],
  })),
  {
    x: -19,
    z: 19,
    ring: 7,
    units: [
      { unit: 'orcGrunt', count: 4 },
      { unit: 'orcThrower', count: 3 },
      { unit: 'orcBrute', count: 2 },
    ],
  },
];

/**
 * The cave map for 2–3 players: each start has its own ore, camps and quarries like on Four
 * Corners, and a mountain stands in the middle. No mission: the last side with a Town Hall
 * wins. The cave holds ore anyone may mine, guarded by orcs; the dragon and the rest are later steps of Phase 9c.)
 */
export const THE_DEEP_MAP = {
  id: 'the-deep',
  name: 'The Deep',
  size: 320,
  seed: 7311,
  terrain: { hillHeight: 11, hillScale: 70 },
  settlement: { halfSize: 28, blend: 14 },
  forest: { scale: 55, threshold: 0.52, strayChance: 0.02 },
  border: { width: 60, mountainHeight: 34 },
  startSlots: SLOTS,
  levelDeposits: true,
  deposits: [...firstSlots(homeDeposits, 2), ...caveDeposits],
  camps: [...firstSlots(homeCamps, 2), ...caveCamps],
  cave,
  groves: [...firstSlots(homeGroves, 3), ...firstSlots(outerQuarries, 2)],
  decorations: [
    {
      kind: 'tree',
      placement: 'forest',
      count: 2600,
      minSpacing: 1.5,
      minScale: 0.5,
      maxScale: 0.9,
    },
    {
      kind: 'tree',
      placement: 'border',
      count: 5400,
      minSpacing: 1.7,
      minScale: 0.5,
      maxScale: 0.9,
    },
    { kind: 'rock', placement: 'scatter', count: 120, minSpacing: 4, minScale: 0.5, maxScale: 1.8 },
  ],
} as const satisfies MapDefinition;
