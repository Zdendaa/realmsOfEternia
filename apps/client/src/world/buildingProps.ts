import {
  BUILDING_PROPS,
  HEXAGON_PACK,
  PROPS,
  type BuildingPropsDefinition,
  type PropSlot,
} from '@roe/game-data';
import type { PlacedFootprint } from '@roe/shared';

/** A finished building whose props are wanted; `modelPath` is the model it is drawn with. */
export interface PropBuilding extends PlacedFootprint {
  definition: { id: string };
  id: number;
  y: number;
  modelPath: string;
}

export interface PlacedProp {
  modelPath: string;
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
}

/**
 * The slots a building uses: the sets for its model, one picked by its id. Halved first,
 * because the id's parity already picks the model of buildings with two.
 */
export function propSlotsOf(
  building: Pick<PropBuilding, 'definition' | 'id' | 'modelPath'>,
): readonly PropSlot[] {
  const entry: BuildingPropsDefinition | undefined =
    BUILDING_PROPS[building.definition.id as keyof typeof BUILDING_PROPS];
  if (!entry) return [];
  const sets = entry.byModel?.[building.modelPath.split('/').pop() ?? ''] ?? entry.sets;
  return sets[Math.floor(building.id / 2) % sets.length] ?? [];
}

/** The props of one building, placed and turned with it. */
export function buildingProps(building: PropBuilding): PlacedProp[] {
  const cos = Math.cos(building.rotation);
  const sin = Math.sin(building.rotation);
  return propSlotsOf(building).map((slot) => ({
    modelPath: PROPS[slot.prop].modelPath,
    x: building.x + slot.x * cos + slot.z * sin,
    y: building.y + (slot.y ?? 0),
    z: building.z - slot.x * sin + slot.z * cos,
    rotation: building.rotation + ((slot.turn ?? 0) * Math.PI) / 180,
    scale: slot.scale ?? HEXAGON_PACK.worldScale,
  }));
}
