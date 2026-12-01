import { isWall } from '@roe/game-data';
import { distanceToFootprint, footprintBounds, type Bounds2D } from '@roe/shared';
import { toPlacedFootprint, type Ruin } from '@roe/sim';
import type { GroundCoverItem } from '../../world/groundCover';
import {
  shapeDistance,
  yardShape,
  type GroundShape,
  type YardBuilding,
} from '../../world/villageGround';
import { boundsOverlap, FLATTEN_REACH } from './groundLevel';

/**
 * A building placed after the world was generated, as the ground cover sees it: nothing
 * grows on its footprint or its gravel yard, and the ground is re-levelled in `area`.
 */
export interface CoverBlocker {
  /** Says everything the cover depends on: type (yard), position and rotation. */
  key: string;
  building: YardBuilding;
  /** Where flattening can change the ground (footprint + `FLATTEN_REACH`). */
  area: Bounds2D;
  yard: GroundShape | null;
  /** Where the yard can be closer than its far distance (union of its parts' bounds). */
  yardArea: Bounds2D | null;
}

/** A ruin also levels the ground under it (see `createStateHeights`). */
export interface CoverRuin {
  key: string;
  area: Bounds2D;
}

function unionBounds(shape: GroundShape): Bounds2D {
  return shape.parts.reduce(
    (u, { bounds: b }) => ({
      minX: Math.min(u.minX, b.minX),
      maxX: Math.max(u.maxX, b.maxX),
      minZ: Math.min(u.minZ, b.minZ),
      maxZ: Math.max(u.maxZ, b.maxZ),
    }),
    { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
  );
}

export function coverBlockers(buildings: readonly YardBuilding[]): CoverBlocker[] {
  return buildings.map((building) => {
    const yard = yardShape(building);
    return {
      key: `${building.definition.id}@${building.x},${building.z},${building.rotation}`,
      building,
      area: footprintBounds(building, FLATTEN_REACH),
      yard,
      yardArea: yard && unionBounds(yard),
    };
  });
}

export function coverRuins(ruins: readonly Ruin[]): CoverRuin[] {
  return ruins
    .filter((r) => !isWall(r.type))
    .map((r) => ({
      key: `ruin${r.id}`,
      area: footprintBounds(toPlacedFootprint(r), FLATTEN_REACH),
    }));
}

/** What a chunk of ground cover at `bounds` depends on, beyond the generated world. */
export interface ChunkChanges {
  /** Buildings whose flattening area reaches the chunk; none = the generated chunk. */
  touching: CoverBlocker[];
  /** Yards that can reach the chunk. */
  yards: GroundShape[];
  /**
   * Changes exactly when the chunk's result can: its blockers, yards, and every ruin
   * that can change ground heights in it. (Starting buildings never move; a destroyed
   * one becomes a ruin.)
   */
  signature: string;
}

export function chunkChanges(
  bounds: Bounds2D,
  blockers: readonly CoverBlocker[],
  ruins: readonly CoverRuin[],
): ChunkChanges {
  const touching = blockers.filter((b) => boundsOverlap(b.area, bounds));
  const near = blockers.filter((b) => b.yardArea && boundsOverlap(b.yardArea, bounds));
  const keys = [
    ...touching.map((b) => b.key),
    '|',
    ...near.map((b) => b.key),
    '|',
    ...ruins.filter((r) => boundsOverlap(r.area, bounds)).map((r) => r.key),
  ];
  return {
    touching,
    yards: near.map((b) => b.yard as GroundShape),
    signature: keys.join(';'),
  };
}

/**
 * The items that still grow: none under the touching buildings, or on any yard.
 * Yards far from the chunk are left out first: outside its bounds a yard is at least
 * `GROUND_LOOK.maxDistance` (2) away, well past the 0.2 that clears an item.
 */
export function keptItems(
  items: readonly GroundCoverItem[],
  { touching, yards }: Pick<ChunkChanges, 'touching' | 'yards'>,
): GroundCoverItem[] {
  return items.filter(
    (t) =>
      !touching.some((c) => distanceToFootprint(c.building, t.x, t.z, 0.4) === 0) &&
      !yards.some((yard) => shapeDistance(yard, t.x, t.z) > -0.2),
  );
}
