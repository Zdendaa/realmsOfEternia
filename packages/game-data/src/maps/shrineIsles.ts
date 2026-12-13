import type { GroveDefinition, MapDefinition } from '@roe/shared';
import { turnPoint } from '@roe/shared';
import { SKIRMISH_WAVES } from './skirmishWaves.js';
import {
  CORNER_SLOTS,
  homeCamps,
  homeDeposits,
  homeGroves,
  outerQuarries,
  ROCKS,
  SHRINE_CAMP,
} from './cornerStarts.js';

/**
 * The water: a dry hub (radius 50) around the Shrine, ringed by a moat to 74, bays 40
 * wide along the axes out to the map edge, and a neck 30 wide along each diagonal from a
 * corner to the hub. Bays and moat are wider than anything reaches across (the Town Hall's
 * sight, 28, is the most): bases can't be shot or watched from the other shore.
 */
const sea = {
  level: -1.2,
  depth: 2.4,
  hubRadius: 50,
  moatOuter: 74,
  bayHalfWidth: 20,
  neckHalfWidth: 15,
  shoreNoise: 3,
} as const;

/**
 * The middle's ore on the axes, 18 from the Shrine (inside the guards' reach and the
 * computer players' "by the shrine" radius): gold north and south, iron east and west, so
 * every start's neck opens between one gold and one iron.
 */
const middleDeposits = [
  { kind: 'gold', x: 0, z: -18, radius: 3, amount: 800 },
  { kind: 'iron', x: 18, z: 0, radius: 3, amount: 900 },
  { kind: 'gold', x: 0, z: 18, radius: 3, amount: 800 },
  { kind: 'iron', x: -18, z: 0, radius: 3, amount: 900 },
] as const;

/** Quarries to fight over, on the hub between the necks, beyond the middle's ore. */
const contestedQuarries: GroveDefinition[] = ([0, 1, 2, 3] as const).map((turn) => ({
  ...ROCKS,
  ...turnPoint({ x: 0, z: -37 }, turn),
  radius: 6,
  count: 10,
}));

/**
 * The water map for 2–4 players: a start in each corner on its own land, with the same
 * home ore, camps and quarries as Four Corners. Water cuts every start off from the others;
 * the only way between two of them leads over their necks and the hub with the Shrine of
 * Eternia, the middle's ore and four quarries. The last side with a Town Hall wins; skeleton
 * waves march on every player from minute 12.
 */
export const SHRINE_ISLES_MAP = {
  id: 'shrine-isles',
  name: 'Shrine Isles',
  size: 320,
  seed: 5172,
  terrain: { hillHeight: 11, hillScale: 70 },
  settlement: { halfSize: 28, blend: 14 },
  forest: { scale: 55, threshold: 0.52, strayChance: 0.02 },
  border: { width: 60, mountainHeight: 34 },
  water: { lakes: [], sea },
  startSlots: CORNER_SLOTS,
  levelDeposits: true,
  deposits: [...homeDeposits, ...middleDeposits],
  camps: [...homeCamps, SHRINE_CAMP],
  // Skeleton waves on every player from minute 12 (no objective: the last Town Hall wins).
  mission: { triggers: SKIRMISH_WAVES },
  // Open ground around the Shrine and the middle's ore, to fight on; woods only at the hub's edge.
  landmarks: [{ building: 'shrine', x: 0, z: 0, rotation: 0, clearing: 28 }],
  groves: [...homeGroves, ...outerQuarries, ...contestedQuarries],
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
