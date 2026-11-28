import { BUILDINGS, type BuildingId } from '../buildings/definitions.js';
import type { BuildingDefinition } from '../buildings/types.js';
import { UNITS, type UnitKind } from '../units/definitions.js';
import type { UnitDefinition } from '../units/types.js';
import type { TechId } from './technologies.js';

/** The technology that unlocks a unit kind, if any. */
export const unitRequirementOf = (kind: UnitKind): TechId | undefined =>
  (UNITS[kind] as UnitDefinition).requires;

/** What researching `tech` makes available: buildings (towers included) and units. */
export function unlocksOf(tech: TechId): { buildings: BuildingId[]; units: UnitKind[] } {
  const buildings = (Object.keys(BUILDINGS) as BuildingId[]).filter(
    (id) => (BUILDINGS[id] as BuildingDefinition).requires === tech,
  );
  const units = (Object.keys(UNITS) as UnitKind[]).filter((id) => unitRequirementOf(id) === tech);
  return { buildings, units };
}
