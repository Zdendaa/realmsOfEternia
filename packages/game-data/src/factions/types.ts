import type { BuildingId } from '../buildings/definitions.js';
import type { AiPersonalityId } from '../match/ai.js';
import type { ResourceId } from '../resources/definitions.js';
import type { TechId } from '../research/technologies.js';
import type { UnitKind } from '../units/definitions.js';

/**
 * What a building does for a faction, as the computer players and the setup code ask for
 * it: they say "the hall", "the ranged training building", never an id. A faction maps
 * each role to its own building, or to null when it has none (the Orcs, say, have no
 * stone wall).
 */
export const BUILDING_ROLES = [
  /** The Town Hall: where a start is, what must fall for a player to lose. */
  'hall',
  'housing',
  'storage',
  'well',
  'field',
  'mill',
  'bakery',
  'lumbermill',
  'quarry',
  'goldMine',
  'ironMine',
  'market',
  /** Where the front line and the pikes are trained. */
  'meleeTraining',
  'rangedTraining',
  'siegeTraining',
  /** Where its flying unit is trained (the Humans have none). */
  'airTraining',
  'library',
  'wall1',
  'wall2',
  'gate1',
  'gate2',
  /** The first and second tower tiers, and the special ones. */
  'tower1',
  'tower2',
  'towerRanged',
  'towerMagic',
  'towerFire',
] as const;
export type BuildingRole = (typeof BUILDING_ROLES)[number];

/** What a unit is for, in the same vocabulary. */
export const UNIT_ROLES = [
  /** Builds, repairs and gathers. */
  'serf',
  /** Works in a production building. */
  'worker',
  'frontline',
  /** The unit the personalities keep a separate share for (a faction may map it to a second melee unit). */
  'pike',
  'ranged',
  'siegeRam',
  'siegeRanged',
  /** Its flying unit (the Humans have none). */
  'air',
  /** The heroes a map hands out, in the order its start slots name them. */
  'heroA',
  'heroB',
  'heroC',
] as const;
export type UnitRole = (typeof UNIT_ROLES)[number];

/** Everything that makes a faction itself. */
export interface FactionDefinition {
  id: string;
  name: string;
  /**
   * Whether the game can be played as it: its menus, icons, voices and look exist. A faction
   * that is not yet ready is data only (the tests cover it; the interface leaves it out).
   */
  playable: boolean;
  /** Building ids it may build or own (including walls, gates and towers). */
  buildings: readonly BuildingId[];
  /** Unit ids it may train, hire or be given (workers, soldiers, siege, heroes). */
  units: readonly UnitKind[];
  /** Technologies its Library offers. */
  technologies: readonly TechId[];
  /**
   * The technologies each AI personality researches at this faction's Library, most
   * important first (what one needs comes before it by itself; what a build order, wall or
   * tower upgrade is waiting for goes ahead of all of them).
   */
  aiResearch: Readonly<Record<AiPersonalityId, readonly TechId[]>>;
  /** Added to `STARTING_RESOURCES` for a seat of this faction that a person plays (what its first army needs that the village does not make). */
  startingBonus?: Partial<Record<ResourceId, number>>;
  buildingRoles: Readonly<Record<BuildingRole, BuildingId | null>>;
  unitRoles: Readonly<Record<UnitRole, UnitKind | null>>;
}
