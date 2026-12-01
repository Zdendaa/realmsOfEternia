import { HEXAGON_PACK } from '../assets/hexagonPack.js';

export interface PropDefinition {
  /** Model file, relative to the client's public root. */
  modelPath: string;
  /** What it covers on the ground, in model units (measured from the model). */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const prop = (file: string, halfX: number, halfZ: number): PropDefinition => ({
  modelPath: `${HEXAGON_PACK.modelDir}props/${file}.glb`,
  bounds: { minX: -halfX, maxX: halfX, minZ: -halfZ, maxZ: halfZ },
});

/** Hexagon pack clutter that stands beside buildings (see `BUILDING_PROPS`). */
export const PROPS = {
  barrel: prop('barrel', 0.1, 0.1),
  bucketWater: prop('bucket_water', 0.07, 0.07),
  bucketArrows: prop('bucket_arrows', 0.07, 0.072),
  crateBig: prop('crate_A_big', 0.105, 0.105),
  crateSmall: prop('crate_A_small', 0.07, 0.07),
  crateLong: prop('crate_long_A', 0.2, 0.1),
  pallet: prop('pallet', 0.15, 0.15),
  sack: prop('sack', 0.053, 0.085),
  lumber: prop('resource_lumber', 0.345, 0.168),
  stone: prop('resource_stone', 0.21, 0.18),
  target: prop('target', 0.12, 0.1),
} as const satisfies Record<string, PropDefinition>;

export type PropId = keyof typeof PROPS;
