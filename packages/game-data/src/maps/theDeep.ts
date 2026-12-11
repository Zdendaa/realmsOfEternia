import type { CaveDefinition, MapDefinition } from '@roe/shared';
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
  entrances: [
    { dx: -1, dz: -1, width: 12 },
    { dx: 1, dz: 1, width: 12 },
    { dx: 1, dz: -1, width: 12 },
  ],
} as const satisfies CaveDefinition;

/**
 * The cave map for 2–3 players: each start has its own ore, camps and quarries like on Four
 * Corners, and a mountain stands in the middle. No mission: the last side with a Town Hall
 * wins. (What lies inside the mountain is added in later steps of Phase 9c.)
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
  deposits: firstSlots(homeDeposits, 2),
  camps: firstSlots(homeCamps, 2),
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
