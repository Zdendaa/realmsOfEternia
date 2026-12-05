import { createBuildRules } from '@roe/shared';
import { hashData } from '../save/hash.js';
import { createNavGrid } from '../nav/navGrid.js';
import type { SimWorld } from '../world/createWorld.js';

/** Sample spacing of the height and water samples, in world units. */
const STEP = 2;

/**
 * A hash of everything a map makes that gameplay depends on: heights (with the border
 * ring), water, where construction is allowed, walkable cells and every tree and rock.
 * Equal fingerprints: the world came out bit for bit the same.
 */
export function worldFingerprint(world: SimWorld): string {
  const { map } = world;
  const reach = map.size / 2 + map.border.width;
  const build = createBuildRules(map, world.water);
  const heights: number[] = [];
  const water: string[] = [];
  for (let z = -reach; z <= reach; z += STEP) {
    let row = '';
    for (let x = -reach; x <= reach; x += STEP) {
      heights.push(world.heights.getHeightAt(x, z));
      row += build.isBuildable(x, z) ? 'b' : world.water.isWater(x, z) ? 'w' : '.';
    }
    water.push(row);
  }
  const nav = createNavGrid(world);
  let walkable = '';
  for (const flags of nav.flags) walkable += flags === 0 ? '1' : '0';
  return hashData({ heights, water, walkable, decorations: world.decorations });
}
