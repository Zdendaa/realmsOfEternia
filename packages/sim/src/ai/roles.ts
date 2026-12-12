import {
  buildingOfRole,
  FACTION_IDS,
  unitOfRole,
  type BuildingId,
  type BuildingRole,
  type FactionId,
  type UnitKind,
  type UnitRole,
} from '@roe/game-data';

/**
 * The computer players speak in roles ("the hall", "the serf", "the ranged unit"); these
 * turn a role into the faction's own id. A role the faction has no building or unit for
 * throws: a manager that needs it must not run for that faction (checked by tests).
 */
export function roleBuilding(faction: FactionId, role: BuildingRole): BuildingId {
  const id = buildingOfRole(faction, role);
  if (id === null) throw new Error(`The ${faction} faction has no ${role} building`);
  return id;
}

export function roleUnit(faction: FactionId, role: UnitRole): UnitKind {
  const id = unitOfRole(faction, role);
  if (id === null) throw new Error(`The ${faction} faction has no ${role} unit`);
  return id;
}

/** Whether `type` is the faction's building for `role` (false when it has none). */
export const isBuildingRole = (faction: FactionId, role: BuildingRole, type: string): boolean =>
  buildingOfRole(faction, role) === type;

/** Whether `type` is the faction's unit for `role` (false when it has none). */
export const isUnitRole = (faction: FactionId, role: UnitRole, type: string): boolean =>
  unitOfRole(faction, role) === type;

/**
 * Whether `type` is the hall of any faction: for another player's buildings, whose faction
 * may differ from the computer player's own (an enemy Town Hall is the one that decides the
 * game, whatever it is called).
 */
export const isAnyHall = (type: string): boolean =>
  FACTION_IDS.some((faction) => buildingOfRole(faction, 'hall') === type);
