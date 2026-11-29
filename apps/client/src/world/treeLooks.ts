import { FOREST_PACK, type TreeKind } from '@roe/game-data';
import { fractalNoise2D, smoothstep, type Decoration, type MapDefinition } from '@roe/shared';

/** Seed offset of the noise that groups pines and leafy trees into stands. */
const STAND_SEED_OFFSET = 0x7e1f;
/** Approximate size of a stand of one kind, in world units. */
const STAND_SCALE = 26;
/**
 * Share of pines (as a threshold on the 0–1 stand noise) on low ground and on the
 * hilltops: lowland forests are mostly leafy, hills mostly pines.
 */
const LOWLAND_CONIFERS = 0.42;
const HILLTOP_CONIFERS = 0.85;

export interface TreeLook {
  kind: TreeKind;
  /** Index into `FOREST_PACK.trees[kind]`. */
  variant: number;
  /** Brightness factor for the instance color, so neighbouring trees differ slightly. */
  shade: number;
}

/** Integer hash of a tree id: neighbouring ids get unrelated variants. */
function hashId(id: number): number {
  let h = Math.imul(id ^ 0x5bd1e995, 0x2c1b3c6d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x297a2d39);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * Which Forest pack model each tree is drawn with. Cosmetic and deterministic (map seed
 * and tree id): the border mountains are all pines, inside the map pines grow in stands
 * that take over the higher ground, and leafy trees fill the lowland forests.
 */
export function createTreeLooks(map: MapDefinition): (tree: Decoration) => TreeLook {
  const half = map.size / 2;
  return (tree) => {
    let conifer = true;
    if (Math.abs(tree.x) <= half && Math.abs(tree.z) <= half) {
      const height = smoothstep(0.3, 0.85, tree.y / map.terrain.hillHeight);
      const stands = fractalNoise2D(
        map.seed + STAND_SEED_OFFSET,
        tree.x / STAND_SCALE,
        tree.z / STAND_SCALE,
        2,
      );
      conifer = stands < LOWLAND_CONIFERS + (HILLTOP_CONIFERS - LOWLAND_CONIFERS) * height;
    }
    const kind: TreeKind = conifer ? 'conifer' : 'leafy';
    const hash = hashId(tree.id);
    return {
      kind,
      variant: hash % FOREST_PACK.trees[kind].length,
      shade: 0.9 + (((hash >>> 8) % 1000) / 1000) * 0.16,
    };
  };
}
