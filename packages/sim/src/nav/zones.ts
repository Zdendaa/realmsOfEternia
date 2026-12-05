import type { SimWorld } from '../world/createWorld.js';
import { cellCenter, isOpenGroundCell, type NavGrid } from './navGrid.js';

/** Zone of a cell that can't be walked (water, cliffs, outside the playable area). */
export const NO_ZONE = -1;
/** Zone of the hub, the dry land in the middle of a sea. */
export const HUB_ZONE = 0;

/** A disc of land that joins the zones around it (the hub of a sea). */
export interface ZoneHub {
  x: number;
  z: number;
  radius: number;
}

/**
 * The hub of the world's sea (its middle), or null on a map without one: its whole island,
 * however far the shoreline noise pushes it out, so no scrap of it counts as a home's.
 */
export function zoneHubOf(world: SimWorld): ZoneHub | null {
  const { sea } = world.water;
  return sea ? { x: 0, z: 0, radius: sea.hubRadius + sea.shoreNoise + 1 } : null;
}

/**
 * The map's land cut into zones that only meet at the hub: on a sea map, each zone is a
 * home that is cut off from the others except through the middle. Static: only the ground
 * counts (water, slopes, the playable edge), never trees, rocks or buildings.
 */
export interface LandZones {
  /** The zone of every cell: `NO_ZONE`, `HUB_ZONE` or 1, 2, … */
  of: Int16Array;
  /** Cells in each zone, by its number (index 0: the hub). */
  sizes: readonly number[];
}

/**
 * Labels the land's zones: open ground within `hub` is the hub, and the rest is flood
 * filled (4-neighbours, in cell order, so the numbering is the same everywhere) with the
 * hub left out. Without a hub, every connected piece of land is a zone and the hub is empty.
 */
export function findLandZones(grid: NavGrid, hub: ZoneHub | null): LandZones {
  const { cols } = grid;
  const of = new Int16Array(grid.flags.length).fill(NO_ZONE);
  let hubSize = 0;
  for (let i = 0; i < of.length; i++) {
    if (!isOpenGroundCell(grid, i) || !hub) continue;
    const c = cellCenter(grid, i);
    if ((c.x - hub.x) ** 2 + (c.z - hub.z) ** 2 < hub.radius * hub.radius) {
      of[i] = HUB_ZONE;
      hubSize++;
    }
  }
  const sizes = [hubSize];

  const stack = new Int32Array(of.length);
  for (let start = 0; start < of.length; start++) {
    if (of[start] !== NO_ZONE || !isOpenGroundCell(grid, start)) continue;
    const zone = sizes.length;
    let size = 0;
    let top = 0;
    stack[top++] = start;
    of[start] = zone;
    const visit = (next: number) => {
      if (of[next] === NO_ZONE && isOpenGroundCell(grid, next)) {
        of[next] = zone;
        stack[top++] = next;
      }
    };
    while (top > 0) {
      const cell = stack[--top] as number;
      size++;
      const col = cell % cols;
      if (col > 0) visit(cell - 1);
      if (col < cols - 1) visit(cell + 1);
      if (cell >= cols) visit(cell - cols);
      if (cell + cols < of.length) visit(cell + cols);
    }
    sizes.push(size);
  }
  return { of, sizes };
}
