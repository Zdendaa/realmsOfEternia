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
 * Quarries to fight over, one between each two neighbouring starts toward the middle: the
 * same distance from every start (about 122 from the nearest two Town Halls), clear of the
 * middle's deposits and camp and of the lakes.
 */
const contestedQuarries: GroveDefinition[] = ([0, 1, 2, 3] as const).map((turn) => ({
  ...ROCKS,
  ...turnPoint({ x: 0, z: -38 }, turn),
  radius: 7,
  count: 12,
}));

const groves = [...homeGroves, ...outerQuarries, ...contestedQuarries];

/** The lakes, one between each two neighbouring corners. */
const lakes = ([0, 1, 2, 3] as const).map((turn) => ({
  ...turnPoint({ x: 0, z: -64 }, turn),
  radius: 11,
  depth: 2.2,
  irregularity: 0.22,
}));

/**
 * The map for 2–4 players: a start in each corner with its own iron and gold along the
 * edges (each guarded by a small camp) and its own quarries, a rich, heavily guarded middle
 * with the Shrine of Eternia, and four quarries between the starts to fight over.
 * The last side with a Town Hall wins; skeleton waves march on every player from minute 12.
 */
export const SKIRMISH_MAP = {
  id: 'skirmish',
  name: 'Four Corners',
  size: 320,
  seed: 4242,
  terrain: { hillHeight: 11, hillScale: 70 },
  settlement: { halfSize: 28, blend: 14 },
  forest: { scale: 55, threshold: 0.52, strayChance: 0.02 },
  border: { width: 60, mountainHeight: 34 },
  water: { lakes },
  startSlots: CORNER_SLOTS,
  // The deposits lie out in the hills: each gets level ground for its mine.
  levelDeposits: true,
  deposits: [
    ...homeDeposits,
    { kind: 'gold', x: 0, z: -15, radius: 3, amount: 800 },
    { kind: 'iron', x: 0, z: 15, radius: 3, amount: 900 },
  ],
  camps: [...homeCamps, SHRINE_CAMP],
  // Skeleton waves on every player from minute 12 (no objective: the last Town Hall wins).
  mission: { triggers: SKIRMISH_WAVES },
  // The prize in the middle: whoever holds it gains gold, healing and hero experience.
  // Open ground around it (the capture ring and a margin to fight on).
  landmarks: [{ building: 'shrine', x: 0, z: 0, rotation: 0, clearing: 12 }],
  groves,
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
