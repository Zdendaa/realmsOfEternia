import { forestModelPath } from '../assets/forestPack.js';

export interface PropDefinition {
  id: string;
  /** Model file, relative to the client's public root. */
  modelPath: string;
  /** Base uniform scale (model units → world units). */
  scale: number;
}

/**
 * Small decorative models around the houses, from the KayKit Forest pack like the forests
 * and quarryable rocks, so the village shows the same tree and rock style as the map. The
 * building packs have no standalone village clutter (barrels, crates and fences are baked
 * into the buildings).
 */
export const PROPS = {
  rocksSmall: { id: 'rocksSmall', modelPath: forestModelPath('Rock_3_A'), scale: 1.3 },
  rocks: { id: 'rocks', modelPath: forestModelPath('Rock_3_G'), scale: 0.85 },
  // Young garden trees, about 3 units tall: smaller than the forest trees.
  gardenTreeA: { id: 'gardenTreeA', modelPath: forestModelPath('Tree_1_A'), scale: 0.72 },
  gardenTreeB: { id: 'gardenTreeB', modelPath: forestModelPath('Tree_2_A'), scale: 0.65 },
  gardenTreeC: { id: 'gardenTreeC', modelPath: forestModelPath('Tree_1_B'), scale: 0.6 },
} as const satisfies Record<string, PropDefinition>;

export type PropId = keyof typeof PROPS;
