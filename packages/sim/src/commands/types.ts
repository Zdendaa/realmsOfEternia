import {
  isAbilityId,
  isBuildingId,
  isTechId,
  isResourceId,
  isUnitKind,
  type AbilityId,
  type TechId,
  type BuildingId,
  type ResourceId,
  type UnitKind,
} from '@roe/game-data';
import type { EntityId, PlayerId, Vec2 } from '@roe/shared';

/**
 * Commands are what a client sends. They never contain the issuing player: the server
 * takes the player from the network session (`IssuedCommand`), so a client can't act
 * on behalf of someone else.
 */
export interface PlaceBuildingCommand {
  type: 'placeBuilding';
  building: BuildingId;
  /** Building center, on the 1-unit grid. */
  x: number;
  z: number;
  /** Rotation in 90° steps (0–3). Integers keep validation exact. */
  quarterTurns: number;
  /**
   * Serfs to send to the new site right away (the player's selection), like an
   * `assignBuilders` for it. Anything else in the list is ignored.
   */
  builderIds?: EntityId[];
}

/**
 * Draw a wall from `from` to `to`: grid points on one of the 8 directions, a whole number
 * of segments apart (`snapWallLine`). Every segment that passes the ground rules becomes
 * a construction site; the others and those already standing are skipped.
 */
export interface PlaceWallCommand {
  type: 'placeWall';
  building: BuildingId;
  from: Vec2;
  to: Vec2;
  /** Serfs to send to the line's first segment right away (see `PlaceBuildingCommand`). */
  builderIds?: EntityId[];
}

/**
 * Turn one of the issuer's wall segments into a gate: it becomes a construction site of
 * the gate for that wall. A finished segment's gate is paid in full; a segment still
 * being built is refunded first.
 */
export interface MakeGateCommand {
  type: 'makeGate';
  segmentId: EntityId;
}

/**
 * Tear down one of the issuer's buildings: a construction site is cancelled, a finished
 * building demolished, with part of its cost refunded (see `DEMOLITION_RULES`).
 */
export interface DemolishCommand {
  type: 'demolish';
  buildingId: EntityId;
}

/** Start upgrading one of the issuer's finished towers into `to`; paid now. */
export interface UpgradeTowerCommand {
  type: 'upgradeTower';
  buildingId: EntityId;
  to: BuildingId;
}

/** Call off a tower's upgrade; its cost is refunded. */
export interface CancelUpgradeCommand {
  type: 'cancelUpgrade';
  buildingId: EntityId;
}

/** Recruit one serf at a Town Hall. */
export interface RecruitSerfCommand {
  type: 'recruitSerf';
  buildingId: EntityId;
}

/**
 * Set where the units from one of the issuer's training buildings (or its hall) go, or
 * clear it with a null target. `nodeId` and `targetId` name what is at the point (see
 * `Rally`).
 */
export interface SetRallyCommand {
  type: 'setRally';
  buildingId: EntityId;
  target: { x: number; z: number; nodeId?: number; targetId?: EntityId } | null;
}

/** Walk the given units to a point (they spread out around it). */
export interface MoveUnitsCommand {
  type: 'moveUnits';
  unitIds: EntityId[];
  x: number;
  z: number;
}

/** Send the given serfs to build a construction site. */
export interface AssignBuildersCommand {
  type: 'assignBuilders';
  unitIds: EntityId[];
  siteId: EntityId;
}

/** Send the given serfs to repair one of the issuer's damaged, finished buildings. */
export interface RepairCommand {
  type: 'repair';
  unitIds: EntityId[];
  buildingId: EntityId;
}

/**
 * Send the given serfs to harvest a tree or rock (decoration id `nodeId`); a group
 * spreads over nearby nodes of the same kind.
 */
export interface GatherCommand {
  type: 'gather';
  unitIds: EntityId[];
  nodeId: number;
}

/** Send the given fighting units after one enemy unit or building, until it falls. */
export interface AttackCommand {
  type: 'attack';
  unitIds: EntityId[];
  targetId: EntityId;
}

/**
 * Walk the given units to a point (spread out like a move), fighting every enemy they
 * meet on the way. Units that don't fight just walk.
 */
export interface AttackMoveCommand {
  type: 'attackMove';
  unitIds: EntityId[];
  x: number;
  z: number;
}

/** Queue one unit at a training building (barracks, archery range); paid now. */
export interface TrainUnitCommand {
  type: 'trainUnit';
  buildingId: EntityId;
  unit: UnitKind;
}

/** Remove the unit at `index` from a building's training queue; its cost is refunded. */
export interface CancelTrainingCommand {
  type: 'cancelTraining';
  buildingId: EntityId;
  index: number;
}

/** Queue a technology at the issuer's Library; paid now. */
export interface StartResearchCommand {
  type: 'startResearch';
  buildingId: EntityId;
  tech: TechId;
}

/**
 * Remove the technology at `index` from the Library's queue, with every later one that
 * needs it; all of them are refunded.
 */
export interface CancelResearchCommand {
  type: 'cancelResearch';
  buildingId: EntityId;
  index: number;
}

/**
 * Swap resources at the issuer's Market: get `amount` of `get`, paying as much `give` as
 * `quoteTrade` says, but no more than `maxPay` (the price the player was shown; prices
 * drift while a command is on its way). Instant.
 */
export interface TradeCommand {
  type: 'trade';
  buildingId: EntityId;
  give: ResourceId;
  get: ResourceId;
  amount: number;
  maxPay: number;
}

/** The given units drop what they are doing (orders, targets, routes) and stand. */
export interface StopCommand {
  type: 'stop';
  unitIds: EntityId[];
}

/**
 * Development only: spawn `count` units of `unit` around (x, z) for `owner` (null:
 * neutral; absent: the issuer). Accepted only by a simulation context created with
 * `dev: true`; the server never creates one.
 */
/**
 * Give up: the issuer has lost, whatever stands. Their village stays, idle, and the match
 * goes on for the others. The server also queues it for a player who has left for good.
 */
export interface SurrenderCommand {
  type: 'surrender';
}

export interface DebugSpawnCommand {
  type: 'debugSpawn';
  unit: UnitKind;
  count: number;
  x: number;
  z: number;
  owner?: PlayerId | null;
}

/**
 * Development only: adds `amount` noise to the cave and to `owner`'s share (absent: the
 * issuer's), to make the dragon stir without digging. Refused on a map with no dragon.
 */
export interface DebugNoiseCommand {
  type: 'debugNoise';
  amount: number;
  owner?: PlayerId;
}

/** Development only: the mission's next wave comes now (then the following one). */
export interface DebugWaveCommand {
  type: 'debugWave';
}

/** Development only: adds `DEBUG_RESOURCES` of every resource to the issuer's stock. */
export interface DebugResourcesCommand {
  type: 'debugResources';
}

/**
 * Development only: a finished walled base with towers around (x, z) for `owner`
 * (absent: the issuer), to try sieges against. See `DEBUG_FORT`.
 */
export interface DebugFortCommand {
  type: 'debugFort';
  x: number;
  z: number;
  owner?: PlayerId;
}

/**
 * Send units to a fallen hero's grave to revive it: fighters attack-move there, others
 * walk there and stay. (Any own unit standing close counts, ordered or not.)
 */
export interface ReviveCommand {
  type: 'revive';
  unitIds: EntityId[];
  graveId: EntityId;
}

/**
 * A hero uses an ability: at nothing (around itself), a point, or a building, as the
 * ability asks. It walks into range first.
 */
export interface UseAbilityCommand {
  type: 'useAbility';
  unitId: EntityId;
  ability: AbilityId;
  target?: { x: number; z: number } | { id: EntityId };
}

/** Development only: gives `amount` experience to the issuer's heroes among `unitIds`. */
export interface DebugExperienceCommand {
  type: 'debugExperience';
  unitIds: EntityId[];
  amount: number;
}

export type Command =
  | ReviveCommand
  | UseAbilityCommand
  | PlaceBuildingCommand
  | PlaceWallCommand
  | MakeGateCommand
  | DemolishCommand
  | UpgradeTowerCommand
  | CancelUpgradeCommand
  | RecruitSerfCommand
  | MoveUnitsCommand
  | AssignBuildersCommand
  | RepairCommand
  | GatherCommand
  | AttackCommand
  | AttackMoveCommand
  | StopCommand
  | TrainUnitCommand
  | SetRallyCommand
  | CancelTrainingCommand
  | StartResearchCommand
  | CancelResearchCommand
  | TradeCommand
  | SurrenderCommand
  | DebugSpawnCommand
  | DebugWaveCommand
  | DebugNoiseCommand
  | DebugResourcesCommand
  | DebugFortCommand
  | DebugExperienceCommand;

/** A command together with the player who issued it, attached by the receiver. */
export interface IssuedCommand {
  issuer: PlayerId;
  command: Command;
}

/** Most units one command may address. */
export const MAX_COMMAND_UNITS = 256;

/** The most experience one `debugExperience` gives. */
const MAX_DEBUG_EXPERIENCE = 10_000;

/** How much of each resource one `debugResources` adds. */
export const DEBUG_RESOURCES = 50;

/** Most units one dev spawn may create. */
export /** The most noise one `debugNoise` adds. */
const MAX_DEBUG_NOISE = 100_000;
export const MAX_DEBUG_SPAWN = 100;

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isEntityId = (v: unknown): v is EntityId =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
/** Decoration ids are indices: 0 is valid. */
const isNodeId = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** A point with finite coordinates (only those are copied), or null. */
function parsePoint(value: unknown): Vec2 | null {
  if (typeof value !== 'object' || value === null) return null;
  const { x, z } = value as Record<string, unknown>;
  return isFiniteNumber(x) && isFiniteNumber(z) ? { x, z } : null;
}

/** A non-empty list of distinct entity ids, or null. */
function parseUnitIds(value: unknown): EntityId[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_COMMAND_UNITS) return null;
  if (!value.every(isEntityId)) return null;
  return [...new Set(value)];
}

/** An optional `builderIds` field: {} when absent, null when malformed. */
function parseBuilders(value: unknown): { builderIds?: EntityId[] } | null {
  if (value === undefined) return {};
  const ids = parseUnitIds(value);
  return ids ? { builderIds: ids } : null;
}

/**
 * Turns untrusted input (a network message) into a well-formed command, or null.
 * Only known fields are copied: anything else in the payload, including a `playerId`
 * or `issuer`, is dropped. Game rules are checked later by `validateCommand`.
 */
export function parseCommand(input: unknown): Command | null {
  if (typeof input !== 'object' || input === null) return null;
  const data = input as Record<string, unknown>;
  switch (data.type) {
    case 'placeBuilding': {
      const { building, x, z, quarterTurns } = data;
      if (!isBuildingId(building) || !isFiniteNumber(x) || !isFiniteNumber(z)) return null;
      if (!isFiniteNumber(quarterTurns)) return null;
      const builders = parseBuilders(data.builderIds);
      if (builders === null) return null;
      return { type: 'placeBuilding', building, x, z, quarterTurns, ...builders };
    }
    case 'placeWall': {
      const { building } = data;
      const from = parsePoint(data.from);
      const to = parsePoint(data.to);
      const builders = parseBuilders(data.builderIds);
      return isBuildingId(building) && from && to && builders
        ? { type: 'placeWall', building, from, to, ...builders }
        : null;
    }
    case 'demolish':
      return isEntityId(data.buildingId) ? { type: 'demolish', buildingId: data.buildingId } : null;
    case 'makeGate':
      return isEntityId(data.segmentId) ? { type: 'makeGate', segmentId: data.segmentId } : null;
    case 'upgradeTower': {
      const { buildingId, to } = data;
      return isEntityId(buildingId) && isBuildingId(to)
        ? { type: 'upgradeTower', buildingId, to }
        : null;
    }
    case 'cancelUpgrade':
      return isEntityId(data.buildingId)
        ? { type: 'cancelUpgrade', buildingId: data.buildingId }
        : null;
    case 'recruitSerf':
      return isEntityId(data.buildingId)
        ? { type: 'recruitSerf', buildingId: data.buildingId }
        : null;
    case 'moveUnits': {
      const unitIds = parseUnitIds(data.unitIds);
      const { x, z } = data;
      if (!unitIds || !isFiniteNumber(x) || !isFiniteNumber(z)) return null;
      return { type: 'moveUnits', unitIds, x, z };
    }
    case 'assignBuilders': {
      const unitIds = parseUnitIds(data.unitIds);
      if (!unitIds || !isEntityId(data.siteId)) return null;
      return { type: 'assignBuilders', unitIds, siteId: data.siteId };
    }
    case 'repair': {
      const unitIds = parseUnitIds(data.unitIds);
      if (!unitIds || !isEntityId(data.buildingId)) return null;
      return { type: 'repair', unitIds, buildingId: data.buildingId };
    }
    case 'surrender':
      return { type: 'surrender' };
    case 'gather': {
      const unitIds = parseUnitIds(data.unitIds);
      if (!unitIds || !isNodeId(data.nodeId)) return null;
      return { type: 'gather', unitIds, nodeId: data.nodeId };
    }
    case 'attack': {
      const unitIds = parseUnitIds(data.unitIds);
      if (!unitIds || !isEntityId(data.targetId)) return null;
      return { type: 'attack', unitIds, targetId: data.targetId };
    }
    case 'attackMove': {
      const unitIds = parseUnitIds(data.unitIds);
      const { x, z } = data;
      if (!unitIds || !isFiniteNumber(x) || !isFiniteNumber(z)) return null;
      return { type: 'attackMove', unitIds, x, z };
    }
    case 'stop': {
      const unitIds = parseUnitIds(data.unitIds);
      return unitIds ? { type: 'stop', unitIds } : null;
    }
    case 'trainUnit': {
      const { buildingId, unit } = data;
      if (!isEntityId(buildingId) || !isUnitKind(unit)) return null;
      return { type: 'trainUnit', buildingId, unit };
    }
    case 'setRally': {
      const { buildingId, target } = data;
      if (!isEntityId(buildingId)) return null;
      if (target === null) return { type: 'setRally', buildingId, target: null };
      const point = parsePoint(target);
      if (!point) return null;
      const { nodeId, targetId } = target as Record<string, unknown>;
      if (nodeId !== undefined && !isNodeId(nodeId)) return null;
      if (targetId !== undefined && !isEntityId(targetId)) return null;
      return {
        type: 'setRally',
        buildingId,
        target: {
          ...point,
          ...(nodeId === undefined ? {} : { nodeId }),
          ...(targetId === undefined ? {} : { targetId }),
        },
      };
    }
    case 'cancelTraining': {
      const { buildingId, index } = data;
      if (!isEntityId(buildingId) || !isNodeId(index)) return null;
      return { type: 'cancelTraining', buildingId, index };
    }
    case 'startResearch': {
      const { buildingId, tech } = data;
      if (!isEntityId(buildingId) || !isTechId(tech)) return null;
      return { type: 'startResearch', buildingId, tech };
    }
    case 'cancelResearch': {
      const { buildingId, index } = data;
      if (!isEntityId(buildingId) || !isNodeId(index)) return null;
      return { type: 'cancelResearch', buildingId, index };
    }
    case 'trade': {
      const { buildingId, give, get, amount, maxPay } = data;
      if (!isEntityId(buildingId) || !isResourceId(give) || !isResourceId(get)) return null;
      if (!isFiniteNumber(amount) || !isFiniteNumber(maxPay)) return null;
      return { type: 'trade', buildingId, give, get, amount, maxPay };
    }
    case 'debugWave':
      return { type: 'debugWave' };
    case 'debugNoise': {
      const { amount, owner } = data;
      if (!Number.isSafeInteger(amount) || (amount as number) < 1) return null;
      if ((amount as number) > MAX_DEBUG_NOISE) return null;
      if (owner !== undefined && typeof owner !== 'string') return null;
      return {
        type: 'debugNoise',
        amount: amount as number,
        ...(owner === undefined ? {} : { owner }),
      };
    }
    case 'debugResources':
      return { type: 'debugResources' };
    case 'revive': {
      const unitIds = parseUnitIds(data.unitIds);
      if (!unitIds || !isEntityId(data.graveId)) return null;
      return { type: 'revive', unitIds, graveId: data.graveId };
    }
    case 'useAbility': {
      const { unitId, ability, target } = data;
      if (!isEntityId(unitId) || !isAbilityId(ability)) return null;
      const command: UseAbilityCommand = { type: 'useAbility', unitId, ability };
      if (target === undefined) return command;
      if (typeof target !== 'object' || target === null) return null;
      const { x, z, id } = target as Record<string, unknown>;
      if (isEntityId(id)) command.target = { id };
      else if (isFiniteNumber(x) && isFiniteNumber(z)) command.target = { x, z };
      else return null;
      return command;
    }
    case 'debugExperience': {
      const unitIds = parseUnitIds(data.unitIds);
      const { amount } = data;
      if (!unitIds || !Number.isSafeInteger(amount) || (amount as number) < 1) return null;
      if ((amount as number) > MAX_DEBUG_EXPERIENCE) return null;
      return { type: 'debugExperience', unitIds, amount: amount as number };
    }
    case 'debugFort': {
      const { x, z, owner } = data;
      if (!isFiniteNumber(x) || !isFiniteNumber(z)) return null;
      if (owner !== undefined && typeof owner !== 'string') return null;
      return { type: 'debugFort', x, z, ...(owner === undefined ? {} : { owner }) };
    }
    case 'debugSpawn': {
      const { unit, count, x, z, owner } = data;
      if (!isUnitKind(unit) || !isFiniteNumber(x) || !isFiniteNumber(z)) return null;
      if (!Number.isSafeInteger(count) || (count as number) < 1) return null;
      if ((count as number) > MAX_DEBUG_SPAWN) return null;
      if (owner !== undefined && owner !== null && typeof owner !== 'string') return null;
      const command: DebugSpawnCommand = { type: 'debugSpawn', unit, count: count as number, x, z };
      if (owner !== undefined) command.owner = owner;
      return command;
    }
    default:
      return null;
  }
}
