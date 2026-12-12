import { useGLTF } from '@react-three/drei';
import {
  BUILDINGS,
  modelPathOf,
  PROPS,
  tileOffsets,
  type BuildingDefinition,
  type ModelPartPlacement,
} from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import type { PlacedBuilding } from '@roe/sim';
import { useMemo } from 'react';
import { useGameStore } from '../../../state/gameStore';
import { buildingProps } from '../../../world/buildingProps';
import { lookTint, type Factions } from '../../orc/orcLook';
import { ModelInstances, type ModelInstance } from './ModelInstances';
import { publicUrl } from './modelAssets';
import { modelFilesOf } from './modelFiles';

// Start downloading every settlement model as soon as this module loads.
for (const definition of Object.values(BUILDINGS) as BuildingDefinition[]) {
  for (const path of modelFilesOf(definition)) {
    useGLTF.preload(publicUrl(path), false);
  }
}
for (const { modelPath } of Object.values(PROPS)) useGLTF.preload(publicUrl(modelPath), false);

/**
 * Model parts left out of the static models, by model file: crops (`FieldCrops` draws
 * them) and spinning parts (`SpinningParts`).
 */
const SKIPPED_MESHES = new Map(
  (Object.values(BUILDINGS) as BuildingDefinition[]).flatMap((d) => {
    const names = [d.cropMesh, d.spinningPart?.mesh].filter((n): n is string => n !== undefined);
    return names.length > 0 ? [[d.modelPath, names] as const] : [];
  }),
);

/** A complete building to draw, with its id (model variant) and owner (roof color). */
export type OwnedBuilding = Omit<PlacedBuilding, 'slot'> & {
  id: number;
  ownerId: PlayerId | null;
};

interface SettlementProps {
  buildings: readonly OwnedBuilding[];
}

/** The clutter beside a building, in its owner's colors. */
function propModels(b: OwnedBuilding, factions: Factions): DrawnModel[] {
  const modelPath = modelPathOf(b.definition, b.id);
  return buildingProps({ ...b, modelPath }).map(({ modelPath: prop, ...instance }) => ({
    modelPath: prop,
    tint: lookTint(factions, b.ownerId),
    instance: { ...instance, owner: b.ownerId },
  }));
}

/**
 * One model instance per building, or one per tile for tiled buildings (fields).
 * Tile offsets are rotated with the building.
 */
function buildingInstances(b: OwnedBuilding, factions: Factions): DrawnModel[] {
  const { definition } = b;
  const rotation = b.rotation + definition.rotationOffset;
  const cos = Math.cos(b.rotation);
  const sin = Math.sin(b.rotation);
  const at = (x: number, z: number) => ({
    x: b.x + x * cos + z * sin,
    z: b.z - x * sin + z * cos,
  });
  // Assembled buildings (the storehouse): one instance per part, in the part's model.
  if (definition.parts) {
    return (definition.parts as readonly ModelPartPlacement[]).map((part) => ({
      modelPath: part.modelPath,
      node: part.node,
      tint: lookTint(factions, b.ownerId),
      instance: {
        ...at(part.x, part.z),
        y: b.y + (part.y ?? 0),
        rotation: rotation + (part.rotation ?? 0),
        scale: part.scale,
        owner: b.ownerId,
      },
    }));
  }
  const modelPath = modelPathOf(definition, b.id);
  return tileOffsets(definition).map((t) => ({
    modelPath,
    tint: lookTint(factions, b.ownerId) ?? definition.tint,
    instance: { ...at(t.x, t.z), y: b.y, rotation, scale: definition.scale, owner: b.ownerId },
  }));
}

interface DrawnModel {
  modelPath: string;
  instance: ModelInstance;
  tint?: string | undefined;
  node?: string | undefined;
}

/** Groups instances by model file, node and tint, so each is drawn instanced once. */
function groupByModel(items: readonly DrawnModel[]) {
  const groups = new Map<string, Omit<DrawnModel, 'instance'> & { instances: ModelInstance[] }>();
  for (const { instance, ...model } of items) {
    const key = `${model.modelPath}|${model.node ?? ''}|${model.tint ?? ''}`;
    const group = groups.get(key);
    if (group) group.instances.push(instance);
    else groups.set(key, { ...model, instances: [instance] });
  }
  return [...groups];
}

/**
 * Renders settlement buildings and their props. Props come from the same list as the
 * buildings, so they appear, disappear and hide in the fog together with them.
 */
export function Settlement({ buildings }: SettlementProps) {
  const factions = useGameStore((state) => state.state.factions);
  const groups = useMemo(
    () =>
      groupByModel(
        buildings.flatMap((b) => [...buildingInstances(b, factions), ...propModels(b, factions)]),
      ),
    [buildings, factions],
  );

  return (
    <>
      {groups.map(([key, group]) => (
        <ModelInstances
          key={key}
          modelPath={group.modelPath}
          instances={group.instances}
          tint={group.tint}
          node={group.node}
          skipMeshes={SKIPPED_MESHES.get(group.modelPath)}
        />
      ))}
    </>
  );
}
