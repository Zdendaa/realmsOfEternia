import type { BuildingId } from '../buildings/definitions.js';
import type { UnitKind } from '../units/definitions.js';
import { HUMAN_FACTION } from './human.js';
import type { BuildingRole, FactionDefinition, UnitRole } from './types.js';

/** The playable factions. */
export const FACTIONS = {
  human: HUMAN_FACTION,
} as const satisfies Record<string, FactionDefinition>;

export type FactionId = keyof typeof FACTIONS;
export const FACTION_IDS = Object.keys(FACTIONS) as readonly FactionId[];
/** What a seat plays unless the setup says otherwise (and what every older save played). */
export const DEFAULT_FACTION: FactionId = 'human';

export const isFactionId = (value: unknown): value is FactionId =>
  typeof value === 'string' && Object.hasOwn(FACTIONS, value);

/**
 * Buildings no faction builds: the Shrine of Eternia is placed by the map. (Monster units
 * are likewise nobody's: `NEUTRAL_UNITS`.)
 */
export const NEUTRAL_BUILDINGS: readonly BuildingId[] = ['shrine'];

/** Units no player trains: the monsters of the camps, the waves and the cave. */
export const NEUTRAL_UNITS: readonly UnitKind[] = [
  'skeletonMinion',
  'skeletonWarrior',
  'skeletonArcher',
  'orcGrunt',
  'orcThrower',
  'orcBrute',
  'dragon',
];

/** The building a faction uses for `role`, or null when it has none. */
export const buildingOfRole = (faction: FactionId, role: BuildingRole): BuildingId | null =>
  (FACTIONS[faction] as FactionDefinition).buildingRoles[role];

/** The unit a faction uses for `role`, or null when it has none. */
export const unitOfRole = (faction: FactionId, role: UnitRole): UnitKind | null =>
  (FACTIONS[faction] as FactionDefinition).unitRoles[role];

/** The faction that owns a building id, or null for a neutral one. */
export function factionOfBuilding(building: BuildingId): FactionId | null {
  return (
    FACTION_IDS.find((id) => (FACTIONS[id].buildings as readonly string[]).includes(building)) ??
    null
  );
}

/** The faction that owns a unit kind, or null for a neutral one (a monster). */
export function factionOfUnit(unit: UnitKind): FactionId | null {
  return FACTION_IDS.find((id) => (FACTIONS[id].units as readonly string[]).includes(unit)) ?? null;
}

/** Whether `type` is the hall of any faction (the Town Hall that decides a game). */
export const isHallBuilding = (type: string): boolean =>
  FACTION_IDS.some((faction) => buildingOfRole(faction, 'hall') === type);

/** Whether `kind` is some faction's serf, the unit that builds and gathers. */
export const isSerfKind = (kind: string): boolean =>
  FACTION_IDS.some((faction) => unitOfRole(faction, 'serf') === kind);

/** Whether `kind` is some faction's production-building worker. */
export const isWorkerKind = (kind: string): boolean =>
  FACTION_IDS.some((faction) => unitOfRole(faction, 'worker') === kind);

/** The worker unit that works in `building`: the one of the faction that owns the building. */
export function workerKindOf(building: BuildingId): UnitKind | null {
  const faction = factionOfBuilding(building);
  return faction === null ? null : unitOfRole(faction, 'worker');
}
