import { BUILDINGS, isWall, modelPathOf, type BuildingDefinition } from '@roe/game-data';
import { isStartingBuilding, toPlacedFootprint, type GameState, type SimWorld } from '@roe/sim';
import { copyGroundMask, stampShape, yardShape, type GroundMask } from './villageGround';
import { doorstepPaving, stampPaving } from './villagePaving';

/** A standing building or a ruin (which keeps the id and place of its building). */
type Placed = GameState['buildings'][number] | GameState['ruins'][number];

/**
 * Stamps the gravel yard and doorstep of a building into the mask, and says which layers
 * changed. Walls stand on grass, and fields have neither.
 */
export function stampBuilding(mask: GroundMask, building: Placed) {
  if (isWall(building.type)) return { gravel: false, paving: false };
  const definition = BUILDINGS[building.type] as BuildingDefinition;
  const placed = {
    ...toPlacedFootprint(building),
    definition,
    modelPath: modelPathOf(definition, building.id),
  };
  const yard = yardShape(placed);
  const doorstep = doorstepPaving(placed);
  return {
    gravel: yard !== null && stampShape(mask, yard) !== null,
    paving: doorstep !== null && stampPaving(mask, doorstep) !== null,
  };
}

/**
 * A copy of the starting villages' ground with everything players have built since, as in
 * a loaded match. Ruins keep their yards. Stamped in the order they were placed (ids only
 * grow), so it equals the ground of a match that was never left.
 */
export function groundOfState(
  initial: GroundMask,
  world: SimWorld,
  state: Pick<GameState, 'buildings' | 'ruins'>,
): GroundMask {
  const mask = copyGroundMask(initial);
  // The starting buildings are in `initial`; a second stamp would widen their yards.
  [...state.buildings, ...state.ruins]
    .filter((b) => !isStartingBuilding(world, b))
    .sort((a, b) => a.id - b.id)
    .forEach((b) => stampBuilding(mask, b));
  return mask;
}
