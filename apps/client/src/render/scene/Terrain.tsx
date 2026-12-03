import { isWall } from '@roe/game-data';
import { footprintBounds, type HeightField } from '@roe/shared';
import { toPlacedFootprint, type BuildingInstance, type Ruin } from '@roe/sim';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClientWorld } from '../../world/decorateWorld';
import { groundOfState } from '../../world/placedGround';
import { createGroundTexture, createPavingPatternTexture } from './groundTexture';
import {
  buildTerrainGeometry,
  createTerrainColorizer,
  updateTerrainRegion,
} from './terrainGeometry';
import { createTerrainMaterial } from './terrainMaterial';
import { FLATTEN_REACH } from './groundLevel';

interface TerrainProps {
  world: ClientWorld;
  /** Current terrain (flattened under every building in the game state). */
  heights: HeightField;
  /** Buildings in the game state; new ones trigger a local terrain update. */
  buildings: readonly BuildingInstance[];
  /** Destroyed buildings; they keep their yards. */
  ruins: readonly Ruin[];
}

/**
 * Heightmap terrain: playable area, border and beyond. The mesh and the village ground are
 * built once from the game state (a loaded match already has buildings); when buildings are
 * placed later, only the vertices around them are re-sampled and their gravel yard and
 * doorstep are stamped into the ground mask.
 */
export function Terrain({ world, heights, buildings, ruins }: TerrainProps) {
  const { map } = world;
  const { lakes } = world.water;
  const colorize = useMemo(() => createTerrainColorizer(map, lakes), [map, lakes]);
  // Built once from the heights at mount; later changes are applied region by region.
  const [geometry] = useState(() => buildTerrainGeometry(map, heights, colorize));
  const [appliedIds] = useState(() => new Set(buildings.map((b) => b.id)));
  // A copy with the yards of everything in `appliedIds`; the world's own stays as made.
  const [villageGround] = useState(() =>
    createGroundTexture(groundOfState(world.ground, world, { buildings, ruins })),
  );
  const pavingPattern = useMemo(() => createPavingPatternTexture(map.seed), [map]);
  const { material } = useMemo(
    () => createTerrainMaterial(map.size / 2, villageGround, pavingPattern),
    [map, villageGround, pavingPattern],
  );
  const lastHeights = useRef(heights);

  useEffect(() => {
    if (lastHeights.current === heights) return;
    lastHeights.current = heights;
    for (const building of buildings) {
      // Walls neither flatten the ground nor stand on gravel.
      if (appliedIds.has(building.id) || isWall(building.type)) continue;
      appliedIds.add(building.id);
      villageGround.addBuilding(building);
      updateTerrainRegion(
        geometry,
        heights,
        footprintBounds(toPlacedFootprint(building), FLATTEN_REACH),
        colorize,
      );
    }
  }, [buildings, heights, geometry, appliedIds, colorize, villageGround]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => villageGround.dispose(), [villageGround]);
  useEffect(() => () => pavingPattern.dispose(), [pavingPattern]);

  return <mesh geometry={geometry} material={material} receiveShadow />;
}
