import type { BuildingId } from '../buildings/definitions.js';
import type { UnitKind } from '../units/definitions.js';
import { FACTIONS, type FactionId } from './factions.js';
import {
  BUILDING_ROLES,
  UNIT_ROLES,
  type BuildingRole,
  type FactionDefinition,
  type UnitRole,
} from './types.js';

/**
 * Map data (the starting village, the heroes a start slot names) is written in the
 * Humans' ids, the language the game began with. A seat of another faction gets the same
 * village and the same heroes with its own: the building that fills the same role, the
 * hero that fills the same hero role. A role the faction has nothing for gives null (the
 * building or hero is left out).
 */
export const CANONICAL_FACTION: FactionId = 'human';

/** The role `id` fills in `faction`, or null (it is not one of its role buildings). */
export function roleOfBuilding(faction: FactionDefinition, id: string): BuildingRole | null {
  return BUILDING_ROLES.find((role) => faction.buildingRoles[role] === id) ?? null;
}

export function roleOfUnit(faction: FactionDefinition, kind: string): UnitRole | null {
  return UNIT_ROLES.find((role) => faction.unitRoles[role] === kind) ?? null;
}

/**
 * `id` of `from` as `to` has it. A building that fills no role (a decoration of the
 * village) stays as it is for the same faction and is left out for another.
 */
export function translateBuildingBetween(
  id: BuildingId,
  from: FactionDefinition,
  to: FactionDefinition,
): BuildingId | null {
  if (from.id === to.id) return id;
  const role = roleOfBuilding(from, id);
  return role === null ? null : (to.buildingRoles[role] as BuildingId | null);
}

export function translateUnitBetween(
  kind: UnitKind,
  from: FactionDefinition,
  to: FactionDefinition,
): UnitKind | null {
  if (from.id === to.id) return kind;
  const role = roleOfUnit(from, kind);
  return role === null ? null : (to.unitRoles[role] as UnitKind | null);
}

const canonical = FACTIONS[CANONICAL_FACTION] as FactionDefinition;

/** A building of the map data as `faction` builds it, or null. */
export const buildingForFaction = (id: BuildingId, faction: FactionId): BuildingId | null =>
  translateBuildingBetween(id, canonical, FACTIONS[faction] as FactionDefinition);

/** A unit (a hero) of the map data as `faction` has it, or null. */
export const unitForFaction = (kind: UnitKind, faction: FactionId): UnitKind | null =>
  translateUnitBetween(kind, canonical, FACTIONS[faction] as FactionDefinition);
