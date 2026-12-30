import {
  GATHER_RULES,
  isHallBuilding,
  isSerfKind,
  trainsOf,
  type BuildingId,
} from '@roe/game-data';
import type { EntityId, Vec2 } from '@roe/shared';
import { findNearestNode, nodeById, remainingAmount } from '../state/resourceNodes.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import type { UnitInstance } from '../state/units.js';
import { withoutKey } from './training.js';
import { startGathering } from '../units/gathering.js';
import {
  assignToRepair,
  assignToSlot,
  formationOffsets,
  freeSlots,
  moveTo,
} from '../units/orders.js';
import type { SimWorld } from '../world/createWorld.js';

/**
 * Where the units a building turns out are to go. `nodeId` (a tree or rock) and
 * `targetId` (one of the owner's buildings) say what serfs do when they get there.
 */
export interface Rally {
  x: number;
  z: number;
  nodeId?: number;
  targetId?: EntityId;
}

export type Rallies = Readonly<Record<EntityId, Rally>>;

/** Buildings that turn out units: the ones that train, and the halls that recruit serfs. */
export const canRally = (type: BuildingId): boolean =>
  trainsOf(type).length > 0 || isHallBuilding(type);

/**
 * `state` with the building's rally point set, or cleared with null. The field is absent
 * while nobody has one, so such a state is exactly what it was without rally points.
 */
export function withRally(state: GameState, buildingId: EntityId, rally: Rally | null): GameState {
  if (!rally && !state.rallies?.[buildingId]) return state;
  const rallies: Record<EntityId, Rally> = rally
    ? { ...state.rallies, [buildingId]: rally }
    : withoutKey(state.rallies ?? {}, buildingId);
  if (Object.keys(rallies).length > 0) return { ...state, rallies };
  const rest = { ...state };
  delete rest.rallies;
  return rest;
}

/** `state` without the rally points of buildings that are gone. */
export function pruneRallies(state: GameState): GameState {
  if (!state.rallies) return state;
  const standing = new Set(state.buildings.map((b) => b.id));
  return Object.keys(state.rallies)
    .map(Number)
    .filter((id) => !standing.has(id))
    .reduce((next, id) => withRally(next, id, null), state);
}

/** Spread around the point, by id, so units that follow each other don't share one spot. */
const SPREAD = formationOffsets(9);

/** What `rallyOrder` needs of the game on the tick a unit comes out. */
export interface RallyContext {
  world: SimWorld;
  buildings: readonly BuildingInstance[];
  units: readonly UnitInstance[];
  resourceNodes: GameState['resourceNodes'];
  buildingDamage: GameState['buildingDamage'];
}

/**
 * The new unit on its way to the rally point. A serf sent to a tree or rock harvests it
 * (or the nearest of its kind once it is gone), one sent to the owner's construction site
 * or damaged building helps there while there is room. Everyone else walks to the point,
 * fighters ready to fight whoever they meet.
 */
export function rallyOrder(game: RallyContext, unit: UnitInstance, rally: Rally): UnitInstance {
  if (isSerfKind(unit.type)) {
    if (rally.nodeId !== undefined) {
      const node = nodeById(game.world, rally.nodeId);
      const target =
        node && remainingAmount(game.world, game.resourceNodes, node.id) > 0
          ? node
          : node &&
            findNearestNode(
              game.world,
              game.resourceNodes,
              node.kind,
              node,
              GATHER_RULES.nextNodeRadius,
            );
      if (target) return { ...unit, ...startGathering(unit, target) };
    }
    const site = game.buildings.find((b) => b.id === rally.targetId);
    if (site && site.ownerId === unit.ownerId) {
      const slot = freeSlots(site, game.units)[0];
      if (slot !== undefined) {
        if (site.status === 'construction') return assignToSlot(unit, site, slot, true);
        if ((game.buildingDamage[site.id] ?? 0) > 0) return assignToRepair(unit, site, slot);
      }
    }
  }
  const offset = SPREAD[unit.id % SPREAD.length] as Vec2;
  const goal = { x: rally.x + offset.x, z: rally.z + offset.z };
  const kind = unit.combat ? 'attackMove' : 'move';
  return { ...unit, task: { kind, ...goal }, movement: moveTo(goal) };
}
