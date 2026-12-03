import { useGLTF } from '@react-three/drei';
import {
  BUILDINGS,
  ICON_ITEMS,
  isWall,
  towerOf,
  type BuildingDefinition,
  type BuildingId,
  type IconId,
  type IconItemId,
} from '@roe/game-data';
import type { HeightField } from '@roe/shared';
import { toPlacedFootprint, type BuildingInstance } from '@roe/sim';
import { useMemo } from 'react';
import { MathUtils } from 'three';
import { FieldCrops } from '../render/scene/settlement/FieldCrops';
import { publicUrl } from '../render/scene/settlement/modelAssets';
import { Settlement, type OwnedBuilding } from '../render/scene/settlement/Settlement';
import { SpinningParts } from '../render/scene/settlement/SpinningParts';
import { TowerToppers } from '../render/towers/TowerToppers';
import { Walls } from '../render/walls/Walls';
import { LOCAL_PLAYER } from '../state/matchConfig';
import { ICON_BUILDING_ID, TO_CAMERA } from './stage';

const FLAT: HeightField = { getHeightAt: () => 0 };

/** A building as it stands in a match, drawn by the game's own renderers. */
function BuildingSubject({ type }: { type: BuildingId }) {
  const building = useMemo(
    (): BuildingInstance => ({
      id: ICON_BUILDING_ID,
      type,
      x: 0,
      z: 0,
      rotation: 0,
      ownerId: LOCAL_PLAYER,
      status: 'complete',
    }),
    [type],
  );
  const list = useMemo(() => [building], [building]);
  const placed = useMemo(
    (): OwnedBuilding[] => [
      {
        ...toPlacedFootprint(building),
        definition: BUILDINGS[type],
        y: 0,
        id: building.id,
        ownerId: building.ownerId,
      },
    ],
    [building, type],
  );
  const standing = useMemo(() => [{ building, y: 0 }], [building]);
  if (isWall(type)) return <Walls walls={list} heights={FLAT} />;
  const definition: BuildingDefinition = BUILDINGS[type];
  return (
    <>
      <Settlement buildings={placed} />
      {definition.cropMesh && <FieldCrops fields={standing} />}
      {definition.spinningPart && <SpinningParts buildings={standing} />}
      {towerOf(type) && <TowerToppers towers={list} heights={FLAT} />}
    </>
  );
}

/** One item, its flat side to the camera. Not instanced: the bow has a morph target. */
function ItemSubject({ item }: { item: IconItemId }) {
  const { modelPath, turn, lean } = ICON_ITEMS[item];
  const { scene } = useGLTF(publicUrl(modelPath), false);
  const [x, y] = turn.map(MathUtils.degToRad) as [number, number];
  return (
    <group quaternion={TO_CAMERA}>
      <group rotation={[0, 0, -MathUtils.degToRad(lean)]}>
        <primitive object={scene} rotation={[x, y, 0]} />
      </group>
    </group>
  );
}

/** What an icon shows. Units are drawn by the page's unit renderers, not here. */
export function IconSubject({ id }: { id: IconId }) {
  const [kind, name] = id.split('/') as [string, string];
  if (kind === 'buildings') return <BuildingSubject type={name as BuildingId} />;
  if (kind === 'items') return <ItemSubject item={name as IconItemId} />;
  return null;
}
