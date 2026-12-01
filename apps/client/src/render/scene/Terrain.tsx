import { BUILDINGS, isWall, modelPathOf, type BuildingDefinition } from '@roe/game-data';
import { footprintBounds, type HeightField, type Lake, type MapDefinition } from '@roe/shared';
import { toPlacedFootprint, type BuildingInstance } from '@roe/sim';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GroundMask } from '../../world/villageGround';
import { createGroundTexture, createPavingPatternTexture } from './groundTexture';
import {
  buildTerrainGeometry,
  createTerrainColorizer,
  updateTerrainRegion,
} from './terrainGeometry';
import { createTerrainMaterial } from './terrainMaterial';
import { FLATTEN_REACH } from './groundLevel';

interface TerrainProps {
  map: MapDefinition;
  /** Current terrain (flattened under every building in the game state). */
  heights: HeightField;
  /** Buildings in the game state; new ones trigger a local terrain update. */
  buildings: readonly BuildingInstance[];
  /** The starting villages' gravel (paths, squares, yards). */
  ground: GroundMask;
  /** Lakes, for sandy banks and dark lake beds in the vertex colors. */
  lakes: readonly Lake[];
}

/**
 * Heightmap terrain: playable area, border and beyond. The mesh is built once; when
 * buildings are placed, only the vertices around them are re-sampled and their gravel yard
 * and doorstep are stamped into the ground mask.
 */
export function Terrain({ map, heights, buildings, ground, lakes }: TerrainProps) {
  const colorize = useMemo(() => createTerrainColorizer(map, lakes), [map, lakes]);
  // Built once from the heights at mount; later changes are applied region by region.
  const [geometry] = useState(() => buildTerrainGeometry(map, heights, colorize));
  const [appliedIds] = useState(() => new Set(buildings.map((b) => b.id)));
  // A copy that gains the yards of buildings placed since; the world's own stays as made.
  const [villageGround] = useState(() => createGroundTexture(ground));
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
      villageGround.addBuilding({
        ...toPlacedFootprint(building),
        definition: BUILDINGS[building.type] as BuildingDefinition,
        modelPath: modelPathOf(BUILDINGS[building.type] as BuildingDefinition, building.id),
      });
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
