import type { BuildingId } from '../buildings/definitions.js';
import type { UnitKind } from '../units/definitions.js';
import { HUMAN_FACTION } from './human.js';
import { ORC_FACTION } from './orc.js';
import type { BuildingRole, FactionDefinition, UnitRole } from './types.js';

/** The playable factions. */
export const FACTIONS = {
  human: HUMAN_FACTION,
  orc: ORC_FACTION,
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

/**
 * What more than one faction has: the economy and siege buildings, the siege engines and
 * the two technologies that unlock them. (Each faction draws them with its own tint and
 * props; a worker or a serf is the faction's own.) Everything else belongs to one faction.
 */
export const SHARED_BUILDINGS: readonly BuildingId[] = [
  'storehouse',
  'lumbermill',
  'quarry',
  'goldMine',
  'ironMine',
  'market',
  'library',
  'siegeWorkshop',
  'palisade',
  'palisadeGate',
  'woodenTower',
];
export const SHARED_UNITS: readonly UnitKind[] = ['ram', 'catapult'];
export const SHARED_TECHNOLOGIES: readonly string[] = ['engineering', 'ballistics'];

/** The factions that may build `building` (none: it is neutral). */
export const factionsOfBuilding = (building: BuildingId): FactionId[] =>
  FACTION_IDS.filter((id) => (FACTIONS[id].buildings as readonly string[]).includes(building));

/** The factions that may have the unit `unit` (none: a monster). */
export const factionsOfUnit = (unit: UnitKind): FactionId[] =>
  FACTION_IDS.filter((id) => (FACTIONS[id].units as readonly string[]).includes(unit));

/** The faction that owns a building id, or null for a neutral one (the first, when shared). */
export const factionOfBuilding = (building: BuildingId): FactionId | null =>
  factionsOfBuilding(building)[0] ?? null;

/** The faction that owns a unit kind, or null for a neutral one (the first, when shared). */
export const factionOfUnit = (unit: UnitKind): FactionId | null => factionsOfUnit(unit)[0] ?? null;

/**
 * Whether a building or unit is part of what can be played now: some faction that is
 * playable offers it, or no faction owns it (monsters, the Shrine). Icons and menus exist
 * for exactly these.
 */
export const isPlayableBuilding = (building: BuildingId): boolean => {
  const owners = factionsOfBuilding(building);
  return owners.length === 0 || owners.some((id) => FACTIONS[id].playable);
};
export const isPlayableUnit = (unit: UnitKind): boolean => {
  const owners = factionsOfUnit(unit);
  return owners.length === 0 || owners.some((id) => FACTIONS[id].playable);
};

/** Whether `type` is the hall of any faction (the Town Hall that decides a game). */
export const isHallBuilding = (type: string): boolean =>
  FACTION_IDS.some((faction) => buildingOfRole(faction, 'hall') === type);

/** Whether `kind` is some faction's serf, the unit that builds and gathers. */
export const isSerfKind = (kind: string): boolean =>
  FACTION_IDS.some((faction) => unitOfRole(faction, 'serf') === kind);

/** Whether `kind` is some faction's production-building worker. */
export const isWorkerKind = (kind: string): boolean =>
  FACTION_IDS.some((faction) => unitOfRole(faction, 'worker') === kind);

/** The worker unit of `faction`, the one that works in its production buildings. */
export const workerKindOf = (faction: FactionId): UnitKind | null => unitOfRole(faction, 'worker');
