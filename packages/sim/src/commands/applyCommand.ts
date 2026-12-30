import {
  BUILDINGS,
  FACTIONS,
  GATHER_RULES,
  isHallBuilding,
  isSerfKind,
  unitOfRole,
  gateFor,
  RESOURCE_IDS,
  isBuildingId,
  trainsOf,
  UNITS,
  upgradesOf,
  type BuildingId,
  type FactionDefinition,
  type ResourceAmounts,
  type UnitKind,
  attackOf,
  type AttackDefinition,
  isHeroId,
  abilityOf,
  maxPerPlayerOf,
  buildingRequirementOf,
  unitRequirementOf,
  researchesAt,
  TECHNOLOGIES,
  isTradedResource,
  MARKET_RESOURCES,
  tradesAt,
} from '@roe/game-data';
import { factionOf } from '../factions/seats.js';
import { workRequiredFor } from '../construction/construction.js';
import { areEnemies } from '../combat/hostility.js';
import { fireTrigger, nextWaveTrigger, triggersOf } from '../mission/mission.js';
import { startUpgrade } from '../combat/upgrades.js';
import { buildingSeen, isVisible } from '../vision/vision.js';
import { entrancePoint, isInPlayableArea, type EntityId, type PlayerId } from '@roe/shared';
import type { SimContext } from '../context/simContext.js';
import { hasFreeHousing, populationOf } from '../economy/population.js';
import { marketOf, quoteTrade, worthOfAmount } from '../economy/market.js';
import { addStats } from '../rules/outcome.js';
import { canAfford, pay, refund, stockOf, withStock } from '../economy/stock.js';
import {
  dequeue,
  enqueue,
  TRAINING_QUEUE_LIMIT,
  trainTicks,
  withoutKey,
} from '../training/training.js';
import { canRally, rallyOrder, withRally } from '../training/rally.js';
import { atFullHealth } from '../research/stats.js';
import { checkPlacement, quarterTurnsToRadians, type PlacementIssue } from '../rules/placement.js';
import { budgetWall, planWall, wallCost, type WallIssue } from '../rules/walls.js';
import { toPlacedFootprint, type BuildingInstance, type GameState } from '../state/gameState.js';
import { nodeById, nodesNear, remainingAmount } from '../state/resourceNodes.js';
import { spawnPoint } from '../state/spawn.js';
import { takesOrders } from '../units/takesOrders.js';
import { createUnit, IDLE, isAlive, type UnitInstance } from '../state/units.js';
import { startGathering } from '../units/gathering.js';
import { canHit } from '../units/flying.js';
import {
  assignToRepair,
  assignToSlot,
  byDistanceTo,
  formationOffsets,
  freeSlots,
  moveTo,
  replaceUnits,
} from '../units/orders.js';
import { gainExperience, hasHero, spawnHero } from '../heroes/heroes.js';
import { abilityIssue, isCastPoint } from '../heroes/abilities.js';
import { approachPoint } from '../combat/buildings.js';
import {
  cancelResearchAt,
  enqueueResearch,
  isUnlocked,
  researchIssues,
  researchOf,
  type ResearchIssue,
} from '../research/research.js';
import { raiseDebugFort } from './debugFort.js';
import { demolish, demolishIssue } from './demolish.js';
import { DEBUG_RESOURCES } from './types.js';
import type {
  DemolishCommand,
  AssignBuildersCommand,
  AttackCommand,
  AttackMoveCommand,
  Command,
  DebugSpawnCommand,
  DebugNoiseCommand,
  DebugFortCommand,
  DebugExperienceCommand,
  UseAbilityCommand,
  ReviveCommand,
  GatherCommand,
  MoveUnitsCommand,
  PlaceBuildingCommand,
  PlaceWallCommand,
  RepairCommand,
  MakeGateCommand,
  UpgradeTowerCommand,
  CancelUpgradeCommand,
  RecruitSerfCommand,
  SetRallyCommand,
  StopCommand,
  CancelTrainingCommand,
  TrainUnitCommand,
  StartResearchCommand,
  CancelResearchCommand,
  TradeCommand,
} from './types.js';

export type CommandIssue =
  | PlacementIssue
  | ResearchIssue
  /** It needs a technology the issuer hasn't researched yet. */
  | 'locked'
  /** Technologies are researched only at a Library. */
  | 'notLibrary'
  /** The issuer already has as many of that building as one player may. */
  | 'limitReached'
  | WallIssue
  /** Only a plain wall segment can become a gate. */
  | 'notWallSegment'
  /** A damaged segment can't be rebuilt as a gate (that would repair it for free). */
  | 'damaged'
  /** That building can't be torn down (the Town Hall). */
  | 'notDemolishable'
  /** There is nothing to repair. */
  | 'notDamaged'
  /** The building can't be upgraded into that. */
  | 'noUpgrade'
  /** The tower is already being upgraded. */
  | 'upgrading'
  /** The tower isn't being upgraded. */
  | 'notUpgrading'
  /** The referenced building doesn't exist. */
  | 'noBuilding'
  /** The issuer doesn't own the building. */
  | 'notOwner'
  /** Serfs are recruited only at a Town Hall. */
  | 'notTownHall'
  /** The building is still under construction. */
  | 'underConstruction'
  /** The building is not a construction site. */
  | 'notConstructionSite'
  /** The issuer already has the maximum number of serfs. */
  | 'unitLimit'
  /** Every place in the issuer's houses and Town Hall is taken. */
  | 'noHousing'
  /** None of the addressed units exists and belongs to the issuer. */
  | 'noUnits'
  /** The issuer's stock can't pay the cost. */
  | 'notEnoughResources'
  /** No harvestable tree or rock with anything left at that id. */
  | 'noResource'
  /** The attack target (a unit or a building) doesn't exist, or the unit is already dead. */
  | 'noTarget'
  /** The attack target isn't an enemy of the issuer. */
  | 'notEnemy'
  /** The issuer has no fallen hero there. */
  | 'noGrave'
  /** The unit has no such ability. */
  | 'noSuchAbility'
  /** The hero's level doesn't unlock it yet. */
  | 'abilityLocked'
  /** Used too recently. */
  | 'onCooldown'
  /** The ability needs another kind of target. */
  | 'badTarget'
  /** The player already has that hero. */
  | 'heroExists'
  /** None of the addressed units can hit the target (rams only hit buildings). */
  | 'cannotAttack'
  /** A development command sent to a simulation that doesn't accept them. */
  | 'devOnly'
  /** The building turns out no units, so it has no rally point. */
  | 'noRally'
  /** The building doesn't train that unit. */
  | 'cannotTrain'
  /** The building's training queue is full. */
  | 'queueFull'
  /** Nothing queued at that place. */
  | 'notQueued'
  /** The map's mission sends no waves. */
  | 'noWave'
  | 'noCave'
  /** The building, unit or technology belongs to another faction than the issuer's. */
  | 'notYourFaction'
  /** The attack target isn't in the issuer's sight (fog of war). */
  | 'notVisible'
  /** Resources are traded only at a Market. */
  | 'notMarket'
  /** That resource can't be traded. */
  | 'notTradable'
  /** A trade needs two different resources. */
  | 'sameResource'
  /** A trade gives a whole number of units, at least 1 and at most the resource's cap. */
  | 'tradeTooLarge'
  /** The trade now costs more than the most the player agreed to pay. */
  | 'priceChanged'
  /** The game is over for the issuer (won or lost): no more orders. */
  | 'gameOver';

export interface CommandCheck {
  ok: boolean;
  /** Every rule that failed, in check order. Empty when `ok`. */
  issues: CommandIssue[];
}

export type CommandResult =
  { ok: true; state: GameState } | { ok: false; state: GameState; check: CommandCheck };

const OK: CommandCheck = { ok: true, issues: [] };
const fail = (...issues: CommandIssue[]): CommandCheck => ({ ok: false, issues });

/**
 * Units among `ids` that exist, are alive, belong to `issuer` and take orders (workers
 * don't), in state order.
 */
function ownUnits(state: GameState, issuer: PlayerId, ids: readonly EntityId[]): UnitInstance[] {
  const wanted = new Set(ids);
  return state.units.filter(
    (u) => wanted.has(u.id) && u.ownerId === issuer && isAlive(u) && takesOrders(u),
  );
}

/** A unit's combat state with no target, strike or leash (after a new order). */
const freshCombat = (unit: UnitInstance): UnitInstance['combat'] =>
  unit.combat && {
    ...unit.combat,
    targetId: null,
    breachId: null,
    provokedBy: null,
    strikeAt: null,
    anchor: null,
  };

/** The serf of the issuer's faction. */
const serfOf = (state: GameState, issuer: PlayerId): UnitKind =>
  unitOfRole(factionOf(state, issuer), 'serf') ?? 'serf';

const findBuilding = (state: GameState, id: EntityId) => state.buildings.find((b) => b.id === id);

function checkRecruit(state: GameState, issuer: PlayerId, command: RecruitSerfCommand) {
  const building = findBuilding(state, command.buildingId);
  if (!building) return fail('noBuilding');
  if (building.ownerId !== issuer) return fail('notOwner');
  if (!isHallBuilding(building.type)) return fail('notTownHall');
  if (building.status !== 'complete') return fail('underConstruction');
  const serf = serfOf(state, issuer);
  const serfs = state.units.filter((u) => u.type === serf && u.ownerId === issuer).length;
  if (serfs >= UNITS[serf].maxPerPlayer) return fail('unitLimit');
  const issues: CommandIssue[] = [];
  if (!hasFreeHousing(populationOf(state, issuer))) issues.push('noHousing');
  if (!canAfford(stockOf(state, issuer), UNITS[serf].cost)) issues.push('notEnoughResources');
  return issues.length === 0 ? OK : fail(...issues);
}

function checkMove(ctx: SimContext, state: GameState, issuer: PlayerId, command: MoveUnitsCommand) {
  const issues: CommandIssue[] = [];
  if (ownUnits(state, issuer, command.unitIds).length === 0) issues.push('noUnits');
  if (!isInPlayableArea(ctx.world.map, command.x, command.z)) issues.push('outOfBounds');
  return issues.length === 0 ? OK : fail(...issues);
}

function checkAssign(state: GameState, issuer: PlayerId, command: AssignBuildersCommand) {
  const site = findBuilding(state, command.siteId);
  if (!site) return fail('noBuilding');
  if (site.ownerId !== issuer) return fail('notOwner');
  if (site.status !== 'construction') return fail('notConstructionSite');
  const serfs = ownUnits(state, issuer, command.unitIds).filter((u) => isSerfKind(u.type));
  return serfs.length === 0 ? fail('noUnits') : OK;
}

function checkRepair(state: GameState, issuer: PlayerId, command: RepairCommand) {
  const base = checkOwnComplete(state, issuer, command.buildingId);
  if (!base.ok) return base;
  if ((state.buildingDamage[command.buildingId] ?? 0) === 0) return fail('notDamaged');
  const serfs = ownUnits(state, issuer, command.unitIds).filter((u) => isSerfKind(u.type));
  return serfs.length === 0 ? fail('noUnits') : OK;
}

function checkGather(ctx: SimContext, state: GameState, issuer: PlayerId, command: GatherCommand) {
  if (remainingAmount(ctx.world, state.resourceNodes, command.nodeId) <= 0) {
    return fail('noResource');
  }
  const serfs = ownUnits(state, issuer, command.unitIds).filter((u) => isSerfKind(u.type));
  return serfs.length === 0 ? fail('noUnits') : OK;
}

function checkAttack(ctx: SimContext, state: GameState, issuer: PlayerId, command: AttackCommand) {
  // A living unit, or a building (complete or a construction site).
  const unit = state.units.find((u) => u.id === command.targetId);
  const target = unit && isAlive(unit) ? unit : findBuilding(state, command.targetId);
  if (!target) return fail('noTarget');
  if (!areEnemies(state.teams, issuer, target.ownerId)) return fail('notEnemy');
  // With fog of war, only what the issuer sees right now can be attacked.
  const vision = ctx.visions.get(issuer);
  if (vision) {
    const seen =
      unit && isAlive(unit)
        ? isVisible(vision, unit.x, unit.z)
        : buildingSeen(vision, target as BuildingInstance);
    if (!seen) return fail('notVisible');
  }
  const fighters = ownUnits(state, issuer, command.unitIds).filter((u) => u.combat);
  if (fighters.length === 0) return fail('noUnits');
  const targetIsUnit = unit !== undefined && isAlive(unit);
  if (
    targetIsUnit &&
    !fighters.some(
      (u) => hitsUnits(u) && canHit(attackOf(u.type) as AttackDefinition, unit as UnitInstance),
    )
  ) {
    return fail('cannotAttack');
  }
  return OK;
}

function checkAttackMove(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: AttackMoveCommand,
) {
  return checkMove(ctx, state, issuer, { ...command, type: 'moveUnits' });
}

function checkStop(state: GameState, issuer: PlayerId, command: StopCommand) {
  return ownUnits(state, issuer, command.unitIds).length === 0 ? fail('noUnits') : OK;
}

/** The issuer's own, complete building: the common checks of training, upgrades and repair. */
function checkOwnComplete(state: GameState, issuer: PlayerId, buildingId: EntityId) {
  const building = findBuilding(state, buildingId);
  if (!building) return fail('noBuilding');
  if (building.ownerId !== issuer) return fail('notOwner');
  if (building.status !== 'complete') return fail('underConstruction');
  return OK;
}

function checkTrain(state: GameState, issuer: PlayerId, command: TrainUnitCommand) {
  const base = checkOwnComplete(state, issuer, command.buildingId);
  if (!base.ok) return base;
  const building = findBuilding(state, command.buildingId) as BuildingInstance;
  if (!trainsOf(building.type).includes(command.unit)) return fail('cannotTrain');
  const issues: CommandIssue[] = [];
  if (!isUnlocked(state.research, issuer, unitRequirementOf(command.unit))) issues.push('locked');
  const queued = state.training[building.id]?.queue.length ?? 0;
  if (queued >= TRAINING_QUEUE_LIMIT) issues.push('queueFull');
  if (!canAfford(stockOf(state, issuer), UNITS[command.unit].cost)) {
    issues.push('notEnoughResources');
  }
  return issues.length === 0 ? OK : fail(...issues);
}

function checkCancelTraining(state: GameState, issuer: PlayerId, command: CancelTrainingCommand) {
  const base = checkOwnComplete(state, issuer, command.buildingId);
  if (!base.ok) return base;
  const queued = state.training[command.buildingId]?.queue.length ?? 0;
  return command.index < queued ? OK : fail('notQueued');
}

function checkSetRally(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: SetRallyCommand,
): CommandCheck {
  const building = findBuilding(state, command.buildingId);
  if (!building) return fail('noBuilding');
  if (building.ownerId !== issuer) return fail('notOwner');
  if (!canRally(building.type)) return fail('noRally');
  const { target } = command;
  if (!target) return OK;
  if (!isInPlayableArea(ctx.world.map, target.x, target.z)) return fail('outOfBounds');
  const { nodeId, targetId } = target;
  if (nodeId !== undefined && remainingAmount(ctx.world, state.resourceNodes, nodeId) <= 0) {
    return fail('noResource');
  }
  if (targetId !== undefined && findBuilding(state, targetId)?.ownerId !== issuer) {
    return fail('noTarget');
  }
  return OK;
}

function checkDebugSpawn(ctx: SimContext, command: DebugSpawnCommand | DebugFortCommand) {
  if (!ctx.dev) return fail('devOnly');
  return isInPlayableArea(ctx.world.map, command.x, command.z) ? OK : fail('outOfBounds');
}

/** Whether `issuer` has researched what a building of `type` needs. */
const buildingUnlocked = (state: GameState, issuer: PlayerId, type: BuildingId) =>
  isUnlocked(state.research, issuer, buildingRequirementOf(type));

/** Whether `issuer` already has as many buildings of `type` as one player may (sites count). */
export function atLimit(state: GameState, issuer: PlayerId, type: BuildingId): boolean {
  const max = maxPerPlayerOf(type);
  if (max === undefined) return false;
  return state.buildings.filter((b) => b.ownerId === issuer && b.type === type).length >= max;
}

/** The issuer's own, complete Library. */
function checkLibrary(state: GameState, issuer: PlayerId, buildingId: EntityId) {
  const base = checkOwnComplete(state, issuer, buildingId);
  if (!base.ok) return base;
  const building = findBuilding(state, buildingId) as BuildingInstance;
  return researchesAt(building.type) ? OK : fail('notLibrary');
}

function checkStartResearch(state: GameState, issuer: PlayerId, command: StartResearchCommand) {
  const base = checkLibrary(state, issuer, command.buildingId);
  if (!base.ok) return base;
  const issues: CommandIssue[] = researchIssues(researchOf(state.research, issuer), command.tech);
  if (!canAfford(stockOf(state, issuer), TECHNOLOGIES[command.tech].cost)) {
    issues.push('notEnoughResources');
  }
  return issues.length === 0 ? OK : fail(...issues);
}

function checkCancelResearch(state: GameState, issuer: PlayerId, command: CancelResearchCommand) {
  const base = checkLibrary(state, issuer, command.buildingId);
  if (!base.ok) return base;
  const queued = researchOf(state.research, issuer).queue.length;
  return command.index < queued ? OK : fail('notQueued');
}

function startResearch(state: GameState, issuer: PlayerId, command: StartResearchCommand) {
  const paid = withStock(
    state,
    issuer,
    pay(stockOf(state, issuer), TECHNOLOGIES[command.tech].cost),
  );
  const current = researchOf(state.research, issuer);
  const research = {
    ...state.research,
    [issuer]: enqueueResearch(current, command.tech, state.tick),
  };
  return { ...paid, research };
}

/** The technology and those that needed it leave the queue; each is refunded. */
function cancelResearch(state: GameState, issuer: PlayerId, command: CancelResearchCommand) {
  const current = researchOf(state.research, issuer);
  const { research, removed } = cancelResearchAt(current, command.index, state.tick);
  const stock = removed.reduce(
    (sum, tech) => refund(sum, TECHNOLOGIES[tech].cost),
    stockOf(state, issuer),
  );
  return {
    ...withStock(state, issuer, stock),
    research: { ...state.research, [issuer]: research },
  };
}

/** Placement rules for the spot, then the cost (an unknown building has no cost to check). */
function checkPlace(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: PlaceBuildingCommand,
): CommandCheck {
  const issues: CommandIssue[] = [...checkPlacement(ctx.world, state, command, ctx.heights).issues];
  const known = isBuildingId(command.building);
  if (known && !buildingUnlocked(state, issuer, command.building)) issues.push('locked');
  if (known && atLimit(state, issuer, command.building)) issues.push('limitReached');
  if (known && !canAfford(stockOf(state, issuer), BUILDINGS[command.building].cost)) {
    issues.push('notEnoughResources');
  }
  return issues.length === 0 ? OK : fail(...issues);
}

/** The line must give at least one segment that can be built and that the stock pays for. */
function checkWall(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: PlaceWallCommand,
): CommandCheck {
  const { building, from, to } = command;
  if (isBuildingId(building) && !buildingUnlocked(state, issuer, building)) return fail('locked');
  const plan = planWall(ctx.world, state, building, from, to, ctx.heights);
  if (plan.issue) return fail(plan.issue);
  if (!plan.segments.some((s) => s.status === 'ok')) {
    return fail(...new Set(plan.segments.flatMap((s) => s.issues)));
  }
  const paid = budgetWall(building, plan, stockOf(state, issuer));
  return paid.segments.some((s) => s.status === 'ok') ? OK : fail('notEnoughResources');
}

function checkDemolish(state: GameState, issuer: PlayerId, command: DemolishCommand) {
  const issue = demolishIssue(state, issuer, command.buildingId);
  return issue ? fail(issue) : OK;
}

function checkUpgrade(state: GameState, issuer: PlayerId, command: UpgradeTowerCommand) {
  const base = checkOwnComplete(state, issuer, command.buildingId);
  if (!base.ok) return base;
  const tower = findBuilding(state, command.buildingId) as BuildingInstance;
  if (!upgradesOf(tower.type).includes(command.to)) return fail('noUpgrade');
  if (state.upgrades[tower.id]) return fail('upgrading');
  if (!buildingUnlocked(state, issuer, command.to)) return fail('locked');
  return canAfford(stockOf(state, issuer), BUILDINGS[command.to].cost)
    ? OK
    : fail('notEnoughResources');
}

function checkCancelUpgrade(state: GameState, issuer: PlayerId, command: CancelUpgradeCommand) {
  const base = checkOwnComplete(state, issuer, command.buildingId);
  if (!base.ok) return base;
  return state.upgrades[command.buildingId] ? OK : fail('notUpgrading');
}

function upgradeTower(state: GameState, issuer: PlayerId, command: UpgradeTowerCommand): GameState {
  const paid = withStock(state, issuer, pay(stockOf(state, issuer), BUILDINGS[command.to].cost));
  const upgrade = startUpgrade(command.to, state.tick);
  return { ...paid, upgrades: { ...state.upgrades, [command.buildingId]: upgrade } };
}

function cancelUpgrade(
  state: GameState,
  issuer: PlayerId,
  command: CancelUpgradeCommand,
): GameState {
  const upgrade = state.upgrades[command.buildingId];
  if (!upgrade) return state;
  const cost = BUILDINGS[upgrade.to].cost;
  const paid = withStock(state, issuer, refund(stockOf(state, issuer), cost));
  return { ...paid, upgrades: withoutKey(state.upgrades, command.buildingId) };
}

/** What turning `segment` into `gate` takes from the stock (a site's cost comes back). */
function stockAfterGate(
  state: GameState,
  issuer: PlayerId,
  segment: BuildingInstance,
  gate: BuildingId,
) {
  const stock = stockOf(state, issuer);
  const available =
    segment.status === 'construction' ? refund(stock, BUILDINGS[segment.type].cost) : stock;
  const cost = BUILDINGS[gate].cost;
  return canAfford(available, cost) ? pay(available, cost) : null;
}

function checkMakeGate(state: GameState, issuer: PlayerId, command: MakeGateCommand) {
  const segment = findBuilding(state, command.segmentId);
  if (!segment) return fail('noBuilding');
  if (segment.ownerId !== issuer) return fail('notOwner');
  const gate = gateFor(segment.type);
  if (!gate) return fail('notWallSegment');
  if (!buildingUnlocked(state, issuer, gate)) return fail('locked');
  if ((state.buildingDamage[segment.id] ?? 0) > 0) return fail('damaged');
  return stockAfterGate(state, issuer, segment, gate) ? OK : fail('notEnoughResources');
}

/**
 * The segment leaves and a gate site takes its spot, under a new id. Material builders
 * were carrying for a refunded site is gone with it (its cost is already back).
 */
function makeGate(state: GameState, issuer: PlayerId, command: MakeGateCommand): GameState {
  const segment = findBuilding(state, command.segmentId) as BuildingInstance;
  const gate = gateFor(segment.type) as BuildingId;
  const stock = stockAfterGate(state, issuer, segment, gate) as ResourceAmounts;
  const site: BuildingInstance = {
    ...segment,
    id: state.nextEntityId,
    type: gate,
    status: 'construction',
  };
  const units = state.units.map((u) =>
    u.carrying?.siteId === segment.id ? { ...u, carrying: null } : u,
  );
  return {
    ...withStock(state, issuer, stock),
    buildings: [...state.buildings.filter((b) => b.id !== segment.id), site],
    construction: {
      ...withoutKey(state.construction, segment.id),
      [site.id]: {
        workDone: 0,
        workRequired: workRequiredFor(gate),
        delivered: {},
      },
    },
    units,
    nextEntityId: state.nextEntityId + 1,
  };
}

function checkTrade(state: GameState, issuer: PlayerId, command: TradeCommand) {
  const base = checkOwnComplete(state, issuer, command.buildingId);
  if (!base.ok) return base;
  const building = findBuilding(state, command.buildingId) as BuildingInstance;
  if (!tradesAt(building.type)) return fail('notMarket');
  const { give, get, amount } = command;
  if (!isTradedResource(give) || !isTradedResource(get)) return fail('notTradable');
  if (give === get) return fail('sameResource');
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > MARKET_RESOURCES[get].maxPerTrade) {
    return fail('tradeTooLarge');
  }
  const { pay: price } = quoteTrade(marketOf(state.market, issuer), state.tick, give, get, amount);
  if (price > command.maxPay) return fail('priceChanged');
  return stockOf(state, issuer)[give] >= price ? OK : fail('notEnoughResources');
}

/** The trade `checkTrade` allowed: paid, received, and the issuer's prices moved. */
function trade(state: GameState, issuer: PlayerId, command: TradeCommand): GameState {
  const { give, get, amount } = command;
  if (!isTradedResource(give) || !isTradedResource(get)) return state;
  const quote = quoteTrade(marketOf(state.market, issuer), state.tick, give, get, amount);
  const stock = refund(pay(stockOf(state, issuer), { [give]: quote.pay }), { [get]: amount });
  return {
    ...withStock(state, issuer, stock),
    market: { ...state.market, [issuer]: quote.market },
    stats: addStats(state.stats, issuer, { worthTraded: worthOfAmount(get, amount) }),
  };
}

/**
 * Whether what the command asks for is in the issuer's faction: the building it places, the
 * tower it upgrades to, the unit it trains, the technology it researches. (The Humans' own
 * list is everything the game had, so an all-Human match never refuses.)
 */
function inRoster(state: GameState, issuer: PlayerId, command: Command): boolean {
  const roster = FACTIONS[factionOf(state, issuer)] as FactionDefinition;
  switch (command.type) {
    case 'placeBuilding':
    case 'placeWall':
    case 'upgradeTower':
      return roster.buildings.includes(
        command.type === 'upgradeTower' ? command.to : command.building,
      );
    case 'trainUnit':
      return roster.units.includes(command.unit);
    case 'startResearch':
      return roster.technologies.includes(command.tech);
    default:
      return true;
  }
}

/** The issuer is out; `decideOutcomes` finds on this tick whether that ends the match. */
const surrender = (state: GameState, issuer: PlayerId): GameState => ({
  ...state,
  outcome: { ...state.outcome, [issuer]: { result: 'lost', at: state.tick, by: 'surrender' } },
});

/** Checks whether `issuer` may execute `command` in `state`. `ctx` must be synced to `state`. */
export function validateCommand(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: Command,
): CommandCheck {
  // Once a player has won or lost, only the dev tools still work for them.
  if (state.outcome[issuer] && !command.type.startsWith('debug')) {
    return fail('gameOver');
  }
  if (!inRoster(state, issuer, command)) return fail('notYourFaction');
  switch (command.type) {
    case 'surrender':
      return { ok: true, issues: [] };
    case 'placeBuilding':
      return checkPlace(ctx, state, issuer, command);
    case 'placeWall':
      return checkWall(ctx, state, issuer, command);
    case 'demolish':
      return checkDemolish(state, issuer, command);
    case 'upgradeTower':
      return checkUpgrade(state, issuer, command);
    case 'cancelUpgrade':
      return checkCancelUpgrade(state, issuer, command);
    case 'makeGate':
      return checkMakeGate(state, issuer, command);
    case 'recruitSerf':
      return checkRecruit(state, issuer, command);
    case 'moveUnits':
      return checkMove(ctx, state, issuer, command);
    case 'assignBuilders':
      return checkAssign(state, issuer, command);
    case 'repair':
      return checkRepair(state, issuer, command);
    case 'gather':
      return checkGather(ctx, state, issuer, command);
    case 'attack':
      return checkAttack(ctx, state, issuer, command);
    case 'attackMove':
      return checkAttackMove(ctx, state, issuer, command);
    case 'stop':
      return checkStop(state, issuer, command);
    case 'trainUnit':
      return checkTrain(state, issuer, command);
    case 'setRally':
      return checkSetRally(ctx, state, issuer, command);
    case 'cancelTraining':
      return checkCancelTraining(state, issuer, command);
    case 'startResearch':
      return checkStartResearch(state, issuer, command);
    case 'cancelResearch':
      return checkCancelResearch(state, issuer, command);
    case 'trade':
      return checkTrade(state, issuer, command);
    case 'debugSpawn': {
      const check = checkDebugSpawn(ctx, command);
      if (!check.ok || !isHeroId(command.unit)) return check;
      // A hero needs an owner without one of that type yet, and comes alone.
      const owner = command.owner === undefined ? issuer : command.owner;
      const taken = owner === null || hasHero(state, owner, command.unit);
      return taken ? fail('heroExists') : OK;
    }
    case 'revive':
      if (!state.graves.some((g) => g.id === command.graveId && g.ownerId === issuer)) {
        return fail('noGrave');
      }
      return ownUnits(state, issuer, command.unitIds).length > 0 ? OK : fail('noUnits');
    case 'useAbility':
      return checkAbility(ctx, state, issuer, command);
    case 'debugExperience':
      if (!ctx.dev) return fail('devOnly');
      return ownUnits(state, issuer, command.unitIds).some((u) => u.hero) ? OK : fail('noUnits');
    case 'debugResources':
      return ctx.dev ? OK : fail('devOnly');
    case 'debugFort':
      return checkDebugSpawn(ctx, command);
    case 'debugNoise':
      if (!ctx.dev) return fail('devOnly');
      return state.cave ? OK : fail('noCave');
    case 'debugWave':
      if (!ctx.dev) return fail('devOnly');
      return nextWaveTrigger(triggersOf(ctx.world.map), state.mission) ? OK : fail('noWave');
  }
}

function placeBuilding(state: GameState, issuer: PlayerId, command: PlaceBuildingCommand) {
  const definition = BUILDINGS[command.building];
  const site: BuildingInstance = {
    id: state.nextEntityId,
    type: command.building,
    x: command.x,
    z: command.z,
    rotation: quarterTurnsToRadians(command.quarterTurns),
    ownerId: issuer,
    status: 'construction',
  };
  const paid = withStock(state, issuer, pay(stockOf(state, issuer), definition.cost));
  const placed: GameState = {
    ...paid,
    buildings: [...state.buildings, site],
    construction: {
      ...state.construction,
      [site.id]: {
        workDone: 0,
        workRequired: workRequiredFor(site.type),
        delivered: {},
      },
    },
    nextEntityId: state.nextEntityId + 1,
  };
  return withBuilders(placed, issuer, command.builderIds, site);
}

/**
 * The serfs among `builderIds` (the player's selection when placing) start building
 * `site` at once, exactly like an `assignBuilders` for it in the same tick.
 */
function withBuilders(
  state: GameState,
  issuer: PlayerId,
  builderIds: readonly EntityId[] | undefined,
  site: BuildingInstance | undefined,
): GameState {
  if (!builderIds || builderIds.length === 0 || !site) return state;
  return sendToWorkSlots(state, issuer, builderIds, site, (serf, slot) =>
    assignToSlot(serf, site, slot, true),
  );
}

/** One construction site per buildable segment, in line order, paid together. */
function placeWall(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: PlaceWallCommand,
): GameState {
  const { building, from, to } = command;
  const plan = budgetWall(
    building,
    planWall(ctx.world, state, building, from, to, ctx.heights),
    stockOf(state, issuer),
  );
  const sites = plan.segments
    .filter((s) => s.status === 'ok')
    .map((segment, i): BuildingInstance => ({
      id: state.nextEntityId + i,
      type: building,
      x: segment.x,
      z: segment.z,
      rotation: segment.rotation,
      ownerId: issuer,
      status: 'construction',
    }));
  const construction = { ...state.construction };
  for (const site of sites) {
    construction[site.id] = {
      workDone: 0,
      workRequired: workRequiredFor(building),
      delivered: {},
    };
  }
  const cost = wallCost(building, plan);
  const placed: GameState = {
    ...withStock(state, issuer, pay(stockOf(state, issuer), cost)),
    buildings: [...state.buildings, ...sites],
    construction,
    nextEntityId: state.nextEntityId + sites.length,
  };
  // Builders start on the first segment; once it stands, idle serfs take the next ones.
  return withBuilders(placed, issuer, command.builderIds, sites[0]);
}

function recruitSerf(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: RecruitSerfCommand,
): GameState {
  const townHall = findBuilding(state, command.buildingId) as BuildingInstance;
  const at = spawnPoint(townHall, state.nextEntityId);
  const kind = serfOf(state, issuer);
  let serf = atFullHealth(state.research, createUnit(state.nextEntityId, kind, issuer, at));
  const rally = state.rallies?.[townHall.id];
  if (rally) serf = rallyOrder({ ...state, world: ctx.world }, serf, rally);
  const paid = withStock(state, issuer, pay(stockOf(state, issuer), UNITS[kind].cost));
  return { ...paid, units: [...state.units, serf], nextEntityId: state.nextEntityId + 1 };
}

/**
 * Sends `units` to spread-out points around (x, z); the nearest unit takes the center.
 * With `fight`, units that fight attack-move there (the others just walk). Any target
 * or leash from before is dropped.
 */
function sendGroup(units: readonly UnitInstance[], x: number, z: number, fight = false) {
  const target = { x, z };
  const offsets = formationOffsets(units.length);
  const changed = new Map<EntityId, UnitInstance>();
  byDistanceTo(units, target).forEach((unit, i) => {
    const offset = offsets[i] ?? { x: 0, z: 0 };
    const goal = { x: x + offset.x, z: z + offset.z };
    const kind = fight && unit.combat ? 'attackMove' : 'move';
    changed.set(unit.id, {
      ...unit,
      task: { kind, ...goal },
      movement: moveTo(goal),
      combat: freshCombat(unit),
    });
  });
  return changed;
}

function moveUnits(state: GameState, issuer: PlayerId, command: MoveUnitsCommand): GameState {
  const changed = sendGroup(ownUnits(state, issuer, command.unitIds), command.x, command.z);
  return { ...state, units: replaceUnits(state.units, changed) };
}

/**
 * An own living hero, an ability it has unlocked and ready, and the kind of target it
 * asks for: a point in the playable area, or an enemy building; seen, unless the
 * ability is one for scouting.
 */
function checkAbility(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: UseAbilityCommand,
): CommandCheck {
  const [hero] = ownUnits(state, issuer, [command.unitId]);
  if (!hero) return fail('noUnits');
  const issue = abilityIssue(hero, command.ability, state.tick);
  if (issue) return fail(issue);
  const definition = abilityOf(command.ability);
  const { target } = command;
  if (definition.target === 'self') return target ? fail('badTarget') : OK;
  const vision = ctx.visions.get(issuer);
  if (definition.target === 'building') {
    if (!target || !('id' in target)) return fail('badTarget');
    const building = findBuilding(state, target.id);
    if (!building) return fail('noTarget');
    if (!areEnemies(state.teams, issuer, building.ownerId)) return fail('notEnemy');
    return vision && !buildingSeen(vision, building) ? fail('notVisible') : OK;
  }
  if (!target || 'id' in target) return fail('badTarget');
  if (!isCastPoint(ctx, target)) return fail('outOfBounds');
  return vision && !definition.blind && !isVisible(vision, target.x, target.z)
    ? fail('notVisible')
    : OK;
}

function useAbility(state: GameState, issuer: PlayerId, command: UseAbilityCommand): GameState {
  const changed = new Map<EntityId, UnitInstance>();
  for (const hero of ownUnits(state, issuer, [command.unitId])) {
    const target = command.target ?? null;
    // Walk there if need be; the ability system stops the hero once it is in range.
    let goal: { x: number; z: number } | null = null;
    if (target && 'id' in target) {
      const building = findBuilding(state, target.id);
      if (building) goal = approachPoint(hero, building);
    } else goal = target;
    changed.set(hero.id, {
      ...hero,
      task: { kind: 'cast', ability: command.ability, target, castAt: null },
      movement: goal ? moveTo(goal) : null,
      activity: goal ? 'walking' : 'idle',
      combat: freshCombat(hero),
    });
  }
  return { ...state, units: replaceUnits(state.units, changed) };
}

/**
 * Fighters attack-move to the grave (revival needs the spot clear of enemies, and then
 * they stand guard); the others walk there and stay until the hero is back.
 */
function revive(state: GameState, issuer: PlayerId, command: ReviveCommand): GameState {
  const grave = state.graves.find((g) => g.id === command.graveId);
  if (!grave) return state;
  const units = ownUnits(state, issuer, command.unitIds);
  const changed = sendGroup(units, grave.x, grave.z, true);
  for (const unit of units) {
    const sent = changed.get(unit.id);
    if (sent && !unit.combat) {
      changed.set(unit.id, { ...sent, task: { kind: 'revive', graveId: grave.id } });
    }
  }
  return { ...state, units: replaceUnits(state.units, changed) };
}

const hitsUnits = (unit: UnitInstance) => !attackOf(unit.type)?.buildingsOnly;

/**
 * Fighters take the target. Ordered at a unit, the ones that can't hit units (rams)
 * attack-move to where it stands instead, so they come along.
 */
function attack(state: GameState, issuer: PlayerId, command: AttackCommand): GameState {
  const changed = new Map<EntityId, UnitInstance>();
  const units = ownUnits(state, issuer, command.unitIds);
  const target = state.units.find((u) => u.id === command.targetId);
  if (target) {
    const escorts = units.filter((u) => u.combat && !hitsUnits(u));
    for (const [id, unit] of sendGroup(escorts, target.x, target.z, true)) changed.set(id, unit);
  }
  for (const unit of units) {
    const combat = freshCombat(unit);
    if (!combat || changed.has(unit.id)) continue;
    changed.set(unit.id, {
      ...unit,
      task: { kind: 'attack', targetId: command.targetId },
      movement: null,
      combat: { ...combat, targetId: command.targetId },
    });
  }
  return { ...state, units: replaceUnits(state.units, changed) };
}

function attackMove(state: GameState, issuer: PlayerId, command: AttackMoveCommand): GameState {
  const changed = sendGroup(ownUnits(state, issuer, command.unitIds), command.x, command.z, true);
  return { ...state, units: replaceUnits(state.units, changed) };
}

/** Stopped units stand where they are; cargo stays in their hands. */
function stop(state: GameState, issuer: PlayerId, command: StopCommand): GameState {
  const changed = new Map<EntityId, UnitInstance>();
  for (const unit of ownUnits(state, issuer, command.unitIds)) {
    changed.set(unit.id, { ...unit, task: IDLE, movement: null, combat: freshCombat(unit) });
  }
  return { ...state, units: replaceUnits(state.units, changed) };
}

function trainUnit(state: GameState, issuer: PlayerId, command: TrainUnitCommand): GameState {
  const paid = withStock(state, issuer, pay(stockOf(state, issuer), UNITS[command.unit].cost));
  const queue = enqueue(state.training[command.buildingId], command.unit, state.tick, (kind) =>
    trainTicks(kind, state.research, issuer),
  );
  return { ...paid, training: { ...state.training, [command.buildingId]: queue } };
}

function cancelTraining(
  state: GameState,
  issuer: PlayerId,
  command: CancelTrainingCommand,
): GameState {
  const current = state.training[command.buildingId];
  const kind = current?.queue[command.index];
  if (!current || kind === undefined) return state;
  const refunded = withStock(state, issuer, refund(stockOf(state, issuer), UNITS[kind].cost));
  const rest = dequeue(current, command.index, state.tick, (next) =>
    trainTicks(next, state.research, issuer),
  );
  const training = rest
    ? { ...state.training, [command.buildingId]: rest }
    : withoutKey(state.training, command.buildingId);
  return { ...refunded, training };
}

function debugResources(state: GameState, issuer: PlayerId): GameState {
  const extra = Object.fromEntries(RESOURCE_IDS.map((id) => [id, DEBUG_RESOURCES]));
  return withStock(state, issuer, refund(stockOf(state, issuer), extra));
}

/**
 * Dev wave: the mission's next wave comes now (then round again, `nextWaveTrigger`). Its
 * trigger counts as fired, so it doesn't fire again on its own.
 */
/** Adds noise to the cave (dev only; `state.cave` exists, as `check` made sure). */
function debugNoise(state: GameState, issuer: PlayerId, command: DebugNoiseCommand): GameState {
  const { cave } = state;
  if (!cave) return state;
  const owner = command.owner ?? issuer;
  const byPlayer = { ...cave.byPlayer, [owner]: (cave.byPlayer[owner] ?? 0) + command.amount };
  return { ...state, cave: { ...cave, noise: cave.noise + command.amount, byPlayer } };
}

function debugWave(ctx: SimContext, state: GameState): GameState {
  const trigger = nextWaveTrigger(triggersOf(ctx.world.map), state.mission);
  if (!trigger) return state;
  const units = [...state.units];
  const fired = fireTrigger(trigger, state.mission, state.tick, {
    buildings: state.buildings,
    units,
    nextEntityId: state.nextEntityId,
    nav: ctx.nav,
  });
  return { ...state, units, ...fired };
}

/** Dev spawn: `count` fresh units spread around the point, appended in id order. */
function debugExperience(
  state: GameState,
  issuer: PlayerId,
  command: DebugExperienceCommand,
): GameState {
  const changed = new Map<EntityId, UnitInstance>();
  for (const unit of ownUnits(state, issuer, command.unitIds)) {
    if (!unit.hero) continue;
    const copy = { ...unit };
    gainExperience(copy, command.amount);
    changed.set(unit.id, copy);
  }
  return { ...state, units: replaceUnits(state.units, changed) };
}

function debugSpawn(state: GameState, issuer: PlayerId, command: DebugSpawnCommand): GameState {
  const owner = command.owner === undefined ? issuer : command.owner;
  if (isHeroId(command.unit)) {
    return owner === null ? state : spawnHero(state, command.unit, owner, command).state;
  }
  const spawned = formationOffsets(command.count).map((offset, i) =>
    atFullHealth(
      state.research,
      createUnit(state.nextEntityId + i, command.unit, owner, {
        x: command.x + offset.x,
        z: command.z + offset.z,
      }),
    ),
  );
  return {
    ...state,
    units: [...state.units, ...spawned],
    nextEntityId: state.nextEntityId + spawned.length,
  };
}

/**
 * The serfs among `unitIds` nearest to the building take its free work slots, each given
 * its task by `assign`. Serfs beyond `maxBuilders` walk to its entrance and wait
 * there, so a big group doesn't stay behind.
 */
function sendToWorkSlots(
  state: GameState,
  issuer: PlayerId,
  unitIds: readonly EntityId[],
  site: BuildingInstance,
  assign: (serf: UnitInstance, slot: number) => UnitInstance,
): GameState {
  const serfs = ownUnits(state, issuer, unitIds).filter((u) => isSerfKind(u.type));
  // Selected serfs already on this building give up their slots first, to be re-sorted.
  const selected = new Set(serfs.map((u) => u.id));
  const others = state.units.filter((u) => !selected.has(u.id));
  const slots = freeSlots(site, others);

  const changed = new Map<EntityId, UnitInstance>();
  const ordered = byDistanceTo(serfs, site);
  ordered.slice(0, slots.length).forEach((serf, i) => {
    changed.set(serf.id, assign(serf, slots[i] as number));
  });
  const extra = ordered.slice(slots.length);
  if (extra.length > 0) {
    const door = entrancePoint(toPlacedFootprint(site), 2.5);
    for (const [id, unit] of sendGroup(extra, door.x, door.z)) changed.set(id, unit);
  }
  return { ...state, units: replaceUnits(state.units, changed) };
}

function assignBuilders(
  state: GameState,
  issuer: PlayerId,
  command: AssignBuildersCommand,
): GameState {
  const site = findBuilding(state, command.siteId) as BuildingInstance;
  return sendToWorkSlots(state, issuer, command.unitIds, site, (serf, slot) =>
    assignToSlot(serf, site, slot, true),
  );
}

function repair(state: GameState, issuer: PlayerId, command: RepairCommand): GameState {
  const building = findBuilding(state, command.buildingId) as BuildingInstance;
  return sendToWorkSlots(state, issuer, command.unitIds, building, (serf, slot) =>
    assignToRepair(serf, building, slot),
  );
}

/**
 * The serf nearest to the node takes it; the others spread over the nearest nodes of
 * the same kind around it (round robin when there are more serfs than nodes).
 */
function gather(ctx: SimContext, state: GameState, issuer: PlayerId, command: GatherCommand) {
  const node = nodeById(ctx.world, command.nodeId);
  if (!node) return state;
  const serfs = byDistanceTo(
    ownUnits(state, issuer, command.unitIds).filter((u) => isSerfKind(u.type)),
    node,
  );
  const nearby = nodesNear(
    ctx.world,
    state.resourceNodes,
    node.kind,
    node,
    GATHER_RULES.nextNodeRadius / 2,
  ).filter((n) => n.id !== node.id);
  const targets = [node, ...nearby].slice(0, serfs.length);
  const changed = new Map<EntityId, UnitInstance>();
  serfs.forEach((serf, i) => {
    const target = targets[i % targets.length] ?? node;
    changed.set(serf.id, { ...serf, ...startGathering(serf, target) });
  });
  return { ...state, units: replaceUnits(state.units, changed) };
}

/**
 * Validates and executes a command. Pure apart from reading the synced context: returns
 * a new state and never mutates the given one. A rejected command returns the unchanged
 * state (same reference).
 */
export function applyCommand(
  ctx: SimContext,
  state: GameState,
  issuer: PlayerId,
  command: Command,
): CommandResult {
  const check = validateCommand(ctx, state, issuer, command);
  if (!check.ok) return { ok: false, state, check };

  switch (command.type) {
    case 'surrender':
      return { ok: true, state: surrender(state, issuer) };
    case 'placeBuilding':
      return { ok: true, state: placeBuilding(state, issuer, command) };
    case 'placeWall':
      return { ok: true, state: placeWall(ctx, state, issuer, command) };
    case 'demolish':
      return { ok: true, state: demolish(state, issuer, command.buildingId) };
    case 'upgradeTower':
      return { ok: true, state: upgradeTower(state, issuer, command) };
    case 'cancelUpgrade':
      return { ok: true, state: cancelUpgrade(state, issuer, command) };
    case 'makeGate':
      return { ok: true, state: makeGate(state, issuer, command) };
    case 'recruitSerf':
      return { ok: true, state: recruitSerf(ctx, state, issuer, command) };
    case 'moveUnits':
      return { ok: true, state: moveUnits(state, issuer, command) };
    case 'assignBuilders':
      return { ok: true, state: assignBuilders(state, issuer, command) };
    case 'repair':
      return { ok: true, state: repair(state, issuer, command) };
    case 'gather':
      return { ok: true, state: gather(ctx, state, issuer, command) };
    case 'attack':
      return { ok: true, state: attack(state, issuer, command) };
    case 'attackMove':
      return { ok: true, state: attackMove(state, issuer, command) };
    case 'stop':
      return { ok: true, state: stop(state, issuer, command) };
    case 'trainUnit':
      return { ok: true, state: trainUnit(state, issuer, command) };
    case 'setRally':
      return { ok: true, state: withRally(state, command.buildingId, command.target) };
    case 'cancelTraining':
      return { ok: true, state: cancelTraining(state, issuer, command) };
    case 'startResearch':
      return { ok: true, state: startResearch(state, issuer, command) };
    case 'cancelResearch':
      return { ok: true, state: cancelResearch(state, issuer, command) };
    case 'trade':
      return { ok: true, state: trade(state, issuer, command) };
    case 'debugSpawn':
      return { ok: true, state: debugSpawn(state, issuer, command) };
    case 'debugNoise':
      return { ok: true, state: debugNoise(state, issuer, command) };
    case 'debugWave':
      return { ok: true, state: debugWave(ctx, state) };
    case 'debugResources':
      return { ok: true, state: debugResources(state, issuer) };
    case 'revive':
      return { ok: true, state: revive(state, issuer, command) };
    case 'useAbility':
      return { ok: true, state: useAbility(state, issuer, command) };
    case 'debugExperience':
      return { ok: true, state: debugExperience(state, issuer, command) };
    case 'debugFort':
      return { ok: true, state: raiseDebugFort(ctx, state, command.owner ?? issuer, command) };
  }
}
