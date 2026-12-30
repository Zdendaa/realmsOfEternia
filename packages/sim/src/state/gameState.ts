import {
  BUILDINGS,
  buildingOfRole,
  DEFAULT_FACTION,
  FACTIONS,
  isBuildingId,
  isTechId,
  isWall,
  productionOf,
  STARTING_RESOURCES,
  unitForFaction,
  unitOfRole,
  type BuildingId,
  type FactionId,
  type FactionDefinition,
  type ResourceAmounts,
  type ResourceId,
  type TechId,
  type UnitKind,
} from '@roe/game-data';
import {
  toSlotPoint,
  type EntityId,
  type Footprint,
  type PlacedFootprint,
  type PlayerId,
} from '@roe/shared';
import type { Teams } from '../combat/hostility.js';
import {
  aiPlayersOf,
  factionsBySlot,
  factionsOf,
  teamsOf,
  type MatchSetup,
  type SeatSetup,
} from '../match/setup.js';
import type { AiPlayers } from '../ai/state.js';
import type { Projectile } from '../combat/projectiles.js';
import type { TowerCooldowns } from '../combat/towers.js';
import type { TowerUpgrades } from '../combat/upgrades.js';
import type { TrainingQueue } from '../training/training.js';
import type { Rallies } from '../training/rally.js';
import type { MarketState } from '../economy/market.js';
import { NO_RESEARCH, type PlayerResearch, type ResearchState } from '../research/research.js';
import { FRESH_MISSION, type MissionState } from '../mission/mission.js';
import type { Outcome, PlayerStats } from '../rules/outcome.js';
import type { SimWorld } from '../world/createWorld.js';
import { RIPE_FIELD, type FieldState } from './fields.js';
import type { Cast, Reveal } from '../heroes/abilities.js';
import type { Grave } from '../heroes/graves.js';
import { initialShrines, type Shrines } from '../landmarks/shrines.js';
import { spawnHero } from '../heroes/heroes.js';
import { createUnit, type UnitInstance } from './units.js';
import { atFullHealth } from '../research/stats.js';
import { hireWorkers } from '../units/workers.js';
import { spawnPoint } from './spawn.js';
import { spawnCamps } from '../combat/camps.js';
import { spawnDragon, type CaveState } from '../cave/state.js';

export type BuildingStatus = 'construction' | 'complete';

export interface BuildingInstance {
  id: EntityId;
  type: BuildingId;
  x: number;
  z: number;
  /** Y rotation in radians. */
  rotation: number;
  /** Owner; null for neutral buildings. */
  ownerId: PlayerId | null;
  /** Player buildings start as construction sites; the starting settlement is complete. */
  status: BuildingStatus;
}

/**
 * The stock `player` starts with: the shared one, plus its faction's bonus when a person
 * plays the seat (a computer player opens the ore camps by itself, and its build decisions
 * read its stock: a head start would only delay its mines). A player without a seat, as in
 * unit tests, gets the plain stock.
 */
function startingStock(player: PlayerId, seats: readonly SeatSetup[]): ResourceAmounts {
  const seat = seats.find((s) => s.player === player);
  const bonus =
    seat && seat.controller.kind !== 'ai'
      ? ((FACTIONS[seat.faction ?? DEFAULT_FACTION] as FactionDefinition).startingBonus ?? {})
      : {};
  const stock: ResourceAmounts = { ...STARTING_RESOURCES };
  for (const [resource, amount] of Object.entries(bonus)) stock[resource as ResourceId] += amount;
  return stock;
}

/**
 * Progress of one construction site, in serf-ticks: each tick every working serf adds 1.
 * Integers keep progress exact on every machine.
 */
export interface ConstructionProgress {
  workDone: number;
  workRequired: number;
  /**
   * Materials delivered so far (the cost was paid at placement; builders carry it over
   * one unit per trip). Work can't get ahead of the delivered share of the cost.
   */
  delivered: Readonly<Partial<Record<ResourceId, number>>>;
}

/**
 * Where a building was destroyed. Ruins don't block anything; the ground stays
 * flattened under them (so terrain heights don't jump), and the client draws the rubble.
 */
export interface Ruin {
  /** The destroyed building's id. */
  id: EntityId;
  type: BuildingId;
  x: number;
  z: number;
  rotation: number;
  ownerId: PlayerId | null;
  /** Tick it was destroyed on. */
  destroyedAt: number;
}

/** Authoritative simulation state. Plain data: serializable, never mutated in place. */
export interface GameState {
  /** Number of simulation ticks run so far. */
  readonly tick: number;
  /** Who is allied with whom; a player without an entry stands alone. */
  readonly teams: Teams;
  /** The computer players' memories, by player. Changes when one gives a command. */
  readonly ai: AiPlayers;
  /** Changes only when buildings are placed or finished, never for progress. */
  readonly buildings: readonly BuildingInstance[];
  /** Construction progress by site (building) id. Changes every tick while serfs build. */
  readonly construction: Readonly<Record<EntityId, ConstructionProgress>>;
  readonly units: readonly UnitInstance[];
  /**
   * Each player's resources (whole numbers). Goods count once delivered to a storage;
   * construction costs are paid from here when a site is placed.
   */
  readonly stocks: Readonly<Record<PlayerId, Readonly<ResourceAmounts>>>;
  /**
   * Remaining amounts of trees and rocks that have been harvested, by decoration id.
   * Untouched nodes are absent (full); 0 means depleted (gone from the world).
   * Changes only when a unit of a resource is taken.
   */
  readonly resourceNodes: Readonly<Record<number, number>>;
  /**
   * Fields by building id (sowing, growing, harvesting). A field without a record is
   * fresh (bare, to be sown). Changes when a plot is sown or harvested.
   */
  readonly fields: Readonly<Record<EntityId, FieldState>>;
  /** Arrows in flight. Changes when one is released or lands. */
  readonly projectiles: readonly Projectile[];
  /** When each tower may shoot again. Changes when one shoots or falls. */
  readonly towerCooldowns: TowerCooldowns;
  /**
   * What each player has researched and has queued at its Library. Changes when research
   * is queued, cancelled or finished.
   */
  readonly research: ResearchState;
  /** Each player's Market prices. Changes only when the player trades (recovery is worked out lazily). */
  readonly market: MarketState;
  /** Towers being upgraded, by building id. Changes when one starts, ends or falls. */
  readonly upgrades: TowerUpgrades;
  /**
   * Training queues by building id (barracks, archery range); absent = nothing queued.
   * Changes when a unit is queued, cancelled or finished.
   */
  readonly training: Readonly<Record<EntityId, TrainingQueue>>;
  /**
   * Rally points by building id (see `training/rally.ts`); absent while nobody has one.
   */
  readonly rallies?: Rallies;
  /**
   * Damage taken by buildings (and construction sites), by building id; absent = unhurt.
   * A building falls when its damage reaches its health (`buildingMaxHealth`).
   */
  readonly buildingDamage: Readonly<Record<EntityId, number>>;
  /** Destroyed buildings, oldest first. Changes when a building falls. */
  readonly ruins: readonly Ruin[];
  /** Which of the mission's triggers have fired, and when. */
  readonly mission: MissionState;
  /** How the game ended, by player; absent while it goes on. Never changes once set. */
  readonly outcome: Readonly<Record<PlayerId, Outcome>>;
  /** Per-player numbers for the end screen (soldiers trained, enemies killed, buildings lost). */
  readonly stats: Readonly<Record<PlayerId, PlayerStats>>;
  /** Fallen heroes waiting to be revived. */
  readonly graves: readonly Grave[];
  /** Who holds each Shrine and how far its bar is, by building id (public). */
  readonly shrines: Shrines;
  /** Abilities that took effect in the last moments, for every screen to show. */
  readonly casts: readonly Cast[];
  /** Stretches of the map abilities show through the fog. */
  readonly reveals: readonly Reveal[];
  /**
   * Path-search cells expanded beyond the per-tick allowance and not yet paid off: while
   * any is left, no new route searches start (`MOVEMENT_RULES.cellsPerTick`).
   */
  readonly pathDebt: number;
  /** The noise of digging in the map's cave and its dragon; absent on maps with no lair. */
  readonly cave?: CaveState;
  /**
   * The faction each player plays, when any is not the Humans; absent in an all-Human match
   * (so such a state is exactly what it was before factions). Read through `factionOf`.
   */
  readonly factions?: Readonly<Record<PlayerId, FactionId>>;
  readonly nextEntityId: EntityId;
}

export interface InitialStateOptions {
  /** A match: every seat gets its start slot's settlement, its team and a stock. */
  setup?: MatchSetup;
  /**
   * Without a setup: owner of the settlement in the first start slot (absent: neutral).
   */
  owner?: PlayerId | null;
  /**
   * Without a setup: further players who start with a stock, holding the next slots
   * (the owner always gets one).
   */
  players?: readonly PlayerId[];
  /** Starting stock of every listed player; defaults to `STARTING_RESOURCES`. */
  resources?: Readonly<ResourceAmounts>;
  /**
   * Technologies every player starts with already researched (tests, scenarios), on top
   * of their start slot's `research`.
   */
  research?: readonly TechId[];
}

/**
 * The starting settlements become the first building instances (ids 1..n), followed by
 * each one's starting serfs next to its first Town Hall. Their fields start ripe.
 */
export function createInitialState(world: SimWorld, options: InitialStateOptions = {}): GameState {
  const { setup } = options;
  /** The player holding each start slot. */
  const holders: (PlayerId | null | undefined)[] = [];
  if (setup) for (const seat of setup.seats) holders[seat.slot] = seat.player;
  else holders.push(options.owner ?? null, ...(options.players ?? []));
  const buildings = world.buildings.map((b, i): BuildingInstance => {
    const type = b.definition.id;
    if (!isBuildingId(type)) throw new Error(`Unknown building type "${type}"`);
    return {
      id: i + 1,
      type,
      x: b.x,
      z: b.z,
      rotation: b.rotation,
      ownerId: b.slot === null ? null : (holders[b.slot] ?? null),
      status: 'complete',
    };
  });

  const stockHolders = holders.filter((p): p is PlayerId => typeof p === 'string');
  const research = startingResearch(
    world,
    holders,
    stockHolders,
    options.research ?? [],
    setup?.seats ?? [],
  );
  let nextEntityId = buildings.length + 1;
  const units: UnitInstance[] = [];
  const slotFactions = setup ? factionsBySlot(setup) : {};
  const factionOfSlot = (slot: number): FactionId => slotFactions[slot] ?? DEFAULT_FACTION;
  for (const slot of world.slots) {
    const faction = factionOfSlot(slot.index);
    const hall = buildingOfRole(faction, 'hall');
    const serf = unitOfRole(faction, 'serf');
    const townHall = buildings.find(
      (b, i) => b.type === hall && world.buildings[i]?.slot === slot.index,
    );
    if (!townHall || serf === null) continue;
    for (let i = 0; i < world.startingSerfs; i++) {
      const at = spawnPoint(townHall, i);
      units.push(atFullHealth(research, createUnit(nextEntityId++, serf, townHall.ownerId, at)));
    }
  }
  const teams = setup ? teamsOf(setup) : {};
  const ai = setup ? aiPlayersOf(setup) : {};
  // Production buildings of an owned starting settlement come with their workers
  // (housing permitting, like any other).
  nextEntityId = hireWorkers(
    teams,
    buildings,
    units,
    nextEntityId,
    research,
    setup ? factionsOf(setup) : undefined,
  );
  // Monster camps guard their spots from the start.
  const camps = spawnCamps(world.map.camps ?? [], nextEntityId);
  units.push(...camps.units);
  nextEntityId = camps.nextEntityId;
  // The dragon sleeps in its lair (a cave with one).
  const dragon = spawnDragon(world, nextEntityId);
  if (dragon) {
    units.push(dragon.unit);
    nextEntityId = dragon.nextEntityId;
  }

  const resources = options.resources ?? STARTING_RESOURCES;
  const stocks = Object.fromEntries(
    stockHolders.map((player) => [
      player,
      options.resources ? { ...resources } : startingStock(player, setup?.seats ?? []),
    ]),
  );
  const fields = Object.fromEntries(
    buildings.filter((b) => productionOf(b.type)?.kind === 'farm').map((b) => [b.id, RIPE_FIELD]),
  );
  const initial: GameState = {
    tick: 0,
    teams,
    ai,
    buildings,
    construction: {},
    units,
    stocks,
    resourceNodes: {},
    fields,
    projectiles: [],
    towerCooldowns: {},
    upgrades: {},
    research,
    market: {},
    training: {},
    buildingDamage: {},
    ruins: [],
    mission: FRESH_MISSION,
    outcome: {},
    stats: {},
    graves: [],
    shrines: initialShrines(buildings),
    casts: [],
    reveals: [],
    pathDebt: 0,
    ...(dragon ? { cave: dragon.cave } : {}),
    ...(setup && factionsOf(setup) ? { factions: factionsOf(setup) } : {}),
    nextEntityId,
  };
  // Each slot's heroes, for the player holding it.
  return world.slots.reduce((withHeroes, slot) => {
    const player = holders[slot.index];
    if (!player) return withHeroes;
    return (slot.heroes ?? []).reduce((state, start) => {
      // The map names the Humans' heroes; another faction has the hero of the same role.
      const hero = unitForFaction(start.hero as UnitKind, factionOfSlot(slot.index));
      return hero === null ? state : spawnHero(state, hero, player, toSlotPoint(slot, start)).state;
    }, withHeroes);
  }, initial);
}

/**
 * Each player's research at the start: `common` plus its slot's and its seat's. Players with nothing
 * researched get no entry. Unknown ids in map data are an error.
 */
function startingResearch(
  world: SimWorld,
  holders: readonly (PlayerId | null | undefined)[],
  players: readonly PlayerId[],
  common: readonly TechId[],
  seats: MatchSetup['seats'],
): ResearchState {
  const research: Record<PlayerId, PlayerResearch> = {};
  for (const player of players) {
    const slot = world.slots.find((s) => holders[s.index] === player);
    const fromSlot = slot?.research ?? [];
    for (const id of fromSlot) {
      if (!isTechId(id)) throw new Error(`Unknown technology "${id}" in start slot ${slot?.index}`);
    }
    const fromSeat = seats.find((s) => s.player === player)?.research ?? [];
    const done = [...new Set([...common, ...(fromSlot as readonly TechId[]), ...fromSeat])];
    if (done.length > 0) research[player] = { ...NO_RESEARCH, done };
  }
  return research;
}

/** True for buildings of the hand-authored starting settlement (not placed by a player). */
export const isStartingBuilding = (world: SimWorld, building: Pick<BuildingInstance, 'id'>) =>
  building.id <= world.buildings.length;

export function toPlacedFootprint(
  building: Pick<BuildingInstance, 'type' | 'x' | 'z' | 'rotation'>,
): PlacedFootprint {
  return {
    x: building.x,
    z: building.z,
    rotation: building.rotation,
    footprint: footprintOf(building.type, building.rotation),
  };
}

/** True for a rotation that is an odd eighth turn (a diagonal wall segment). */
const isDiagonal = (rotation: number) => Math.round(rotation / (Math.PI / 4)) % 2 !== 0;

/**
 * The ground a building of `type` covers at `rotation`: its definition's footprint,
 * except that a diagonal wall segment is √2 longer than a straight one (it spans the
 * same distance along both axes).
 */
export function footprintOf(type: BuildingId, rotation: number): Footprint {
  const { footprint } = BUILDINGS[type];
  return isWall(type) && isDiagonal(rotation)
    ? { w: footprint.w * Math.SQRT2, d: footprint.d }
    : footprint;
}
