import { BUILDINGS, productionOf, PROFESSIONS } from '@roe/game-data';
import type { BuildingInstance, UnitInstance } from '@roe/sim';

/** Why a click on this worker selected nothing. */
export function workerHintText(unit: UnitInstance, buildings: readonly BuildingInstance[]) {
  const task = unit.task;
  const building =
    task.kind === 'work' ? buildings.find((b) => b.id === task.buildingId) : undefined;
  const profession = building && productionOf(building.type)?.profession;
  if (!building || !profession) return 'Worker: works on its own and takes no orders';
  const name = PROFESSIONS[profession].name;
  return `${name}: works for the ${BUILDINGS[building.type].name} and takes no orders`;
}
