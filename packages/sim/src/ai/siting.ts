import { AI_RULES, depositOf, productionOf, towerOf, type BuildingId } from '@roe/game-data';
import { isBuildingRole } from './roles.js';
import type { Decoration, DecorationKind, Vec2 } from '@roe/shared';
import type { SpotOptions, SpotSearch } from './buildingSpot.js';
import { depositAt, openDeposits } from './deposits.js';
import type { ManagerInput } from './manager.js';
import { isUnsafe } from './memory.js';
import { rallyPoint } from './targets.js';
import { dmath } from '@roe/shared';

/** Towers keep this far inside the line of the wall. */
const WALL_CLEARANCE = 4;
/** How far from its starting point a search for an ordinary building goes. */
const SEARCH_RADIUS = 45;
/** A harvesting building wants this many nodes within most of its work radius. */
const MIN_NODES: Readonly<Record<DecorationKind, number>> = { tree: 12, rock: 3 };
const WORK_SHARE = 0.8;
/** Nodes this close to one another count as one patch. */
const PATCH_RADIUS = 10;
/** The most nodes looked at when choosing a patch. */
const PATCH_NODES = 120;
/** How far around a deposit away from home the search for a mine's spot goes. */
const DEPOSIT_SEARCH = 6;
/** How far from the middle of a patch the search goes. */
const PATCH_SEARCH = 18;

const within = (a: Vec2, b: Vec2, radius: number) =>
  (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= radius * radius;

const safe = ({ memory, knowledge }: ManagerInput) => {
  return (point: Vec2) => !isUnsafe(memory, knowledge.deposits, point);
};

/** The safe, reachable trees or rocks of its surroundings. */
function safeNodes(input: ManagerInput, kind: DecorationKind): Decoration[] {
  const { knowledge } = input;
  if (!knowledge.townHall) return [];
  const radius = AI_RULES.farGatherRadius;
  return knowledge.nodesAround(kind, knowledge.townHall, radius, PATCH_NODES, safe(input));
}

/** The node with the most others around it (the first of equals): the best patch. */
function richest(nodes: readonly Decoration[]): Decoration | null {
  let best: Decoration | null = null;
  let most = 0;
  for (const node of nodes) {
    const count = nodes.filter((other) => within(node, other, PATCH_RADIUS)).length;
    if (count > most) {
      best = node;
      most = count;
    }
  }
  return best;
}

/**
 * One decision's share (from candidate `from`) of the search for where it would put
 * `building` now: mines on a deposit it has seen unguarded;
 * lumbermills and quarries by the best patch of trees or rocks; fields by the mill; a
 * storehouse by the rocks it gathers; everything else around the Town Hall. Never near
 * where it saw enemies, or by a deposit it hasn't seen unguarded.
 */
export function siteFor(input: ManagerInput, building: BuildingId, from: number): SpotSearch {
  const { knowledge, findSpot } = input;
  const hall = knowledge.townHall;
  if (!hall) return { kind: 'none' };
  const isSafe = safe(input);

  if (depositOf(building)) {
    // Home deposits are searched around the Town Hall; one by a shrine, around itself.
    const deposit = openDeposits(input, building)[0];
    const home = !deposit || within(deposit, hall, AI_RULES.farGatherRadius);
    const options: SpotOptions = {
      near: home ? hall : deposit,
      radius: home ? AI_RULES.farGatherRadius : deposit.radius + DEPOSIT_SEARCH,
      accept: (spot) => {
        const index = depositAt(knowledge.deposits, spot);
        return input.memory.deposits[index] === 'clear' && isSafe(spot);
      },
    };
    return findSpot(building, options, from);
  }
  if (towerOf(building)) {
    // On the side the enemy comes from: toward the middle of the map.
    const { towerDistance, wall } = input.personality;
    const near = rallyPoint(hall, towerDistance);
    // Towers stay behind its wall, so they don't take the wall's ground.
    const inside = (spot: Vec2) =>
      !wall || dmath.hypot(spot.x - hall.x, spot.z - hall.z) < wall.distance - WALL_CLEARANCE;
    const accept = (spot: Vec2) => isSafe(spot) && inside(spot);
    return findSpot(building, { near, radius: AI_RULES.towerRadius, accept }, from);
  }
  const production = productionOf(building);
  if (production?.kind === 'harvest') {
    const nodes = safeNodes(input, production.node);
    const patch = richest(nodes);
    if (!patch) return { kind: 'none' };
    const reach = production.workRadius * WORK_SHARE;
    const options: SpotOptions = {
      near: patch,
      radius: PATCH_SEARCH,
      accept: (spot) =>
        isSafe(spot) &&
        nodes.filter((node) => within(spot, node, reach)).length >= MIN_NODES[production.node],
    };
    return findSpot(building, options, from);
  }
  let near: Vec2 = hall;
  if (production?.kind === 'farm') {
    near =
      knowledge.buildings.find((b) => isBuildingRole(knowledge.faction, 'mill', b.type)) ?? hall;
  } else if (isBuildingRole(knowledge.faction, 'storage', building)) {
    near =
      knowledge.buildings.find((b) => isBuildingRole(knowledge.faction, 'quarry', b.type)) ??
      richest(safeNodes(input, 'rock')) ??
      hall;
  }
  return findSpot(building, { near, radius: SEARCH_RADIUS, accept: isSafe }, from);
}
