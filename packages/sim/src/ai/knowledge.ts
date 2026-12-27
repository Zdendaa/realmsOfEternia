import {
  AI_RULES,
  COMBAT_RULES,
  type AbilityId,
  type BuildingId,
  type FactionId,
} from '@roe/game-data';
import { factionOf } from '../factions/seats.js';
import { isBuildingRole } from './roles.js';
import {
  dmath,
  caveZoneAt,
  startSlotsOf,
  type Decoration,
  type DecorationKind,
  type DepositDefinition,
  type EntityId,
  type PlayerId,
  type Vec2,
} from '@roe/shared';
import { areAllies, areEnemies } from '../combat/hostility.js';
import { ensureVision, type SimContext } from '../context/simContext.js';
import { populationOf, type Population } from '../economy/population.js';
import { marketOf, type PlayerMarket } from '../economy/market.js';
import { stockOf } from '../economy/stock.js';
import { researchOf, type PlayerResearch, type ResearchState } from '../research/research.js';
import { cellCenterOf, nearestWalkableCell } from '../nav/navGrid.js';
import { seaDetour } from '../nav/zones.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import { gatherReach, nodeById, nodesNear } from '../state/resourceNodes.js';
import { isAlive, type CastTarget, type UnitInstance } from '../state/units.js';
import { castInRange } from '../heroes/abilities.js';
import { findCutOff } from '../rules/enclosure.js';
import { planWall } from '../rules/walls.js';
import { viewOf } from '../vision/view.js';
import { marchLegs, seaMarchLegs } from './route.js';
import type { SimWorld } from '../world/createWorld.js';
import { buildingSeen, isVisible, updateVision } from '../vision/vision.js';

/** The trees and rocks this close to its Town Hall are home ground: it gathers there first. */
export const HOME_RADIUS = 45;

/**
 * What a computer player knows when it decides: what a human in its seat sees right now,
 * and the trees and rocks of its home ground. Managers get this, never the `GameState`,
 * so they can't use anything hidden by the fog. What it should remember from earlier has
 * to be kept in its `AiState`.
 */
export interface AiKnowledge {
  readonly player: PlayerId;
  /** The faction it plays: what its roles (the hall, the serf...) mean. */
  readonly faction: FactionId;
  readonly tick: number;
  readonly stock: ReturnType<typeof stockOf>;
  /** Its own Market prices. */
  readonly market: PlayerMarket;
  readonly population: Population;
  /** Its own living units. */
  readonly units: readonly UnitInstance[];
  /** Living allied units. */
  readonly allyUnits: readonly UnitInstance[];
  /** Living units of enemies and monsters in sight. */
  readonly enemyUnits: readonly UnitInstance[];
  /** Its own buildings and construction sites. */
  readonly buildings: readonly BuildingInstance[];
  /** Others' buildings in sight right now. */
  readonly otherBuildings: readonly BuildingInstance[];
  /** Its (first) finished Town Hall, or null when it has none. */
  readonly townHall: BuildingInstance | null;
  /** Progress of its construction sites, and the damage of its buildings. */
  readonly construction: GameState['construction'];
  readonly buildingDamage: GameState['buildingDamage'];
  /** The map's ore deposits (map knowledge: who guards them is not). */
  readonly deposits: readonly DepositDefinition[];
  readonly mapSize: number;
  /** The map's start positions (map knowledge: who holds them is not). */
  readonly startSlots: readonly Vec2[];
  /** The map's shrines and who holds them (public: the map places them, a taking is announced). */
  readonly shrines: readonly AiShrine[];
  /** What it has researched and has queued. */
  readonly research: PlayerResearch;
  /** The same as a research record (its own only), for its units' and buildings' stats. */
  readonly researchState: ResearchState;
  /** Its training queues and tower upgrades. */
  readonly training: GameState['training'];
  readonly upgrades: GameState['upgrades'];
  /**
   * How many segments of a wall line could be built now, by the same rules as a human's
   * wall; none when the wall would shut some of its own units or sites away.
   */
  readonly wallRoom: (building: BuildingId, from: Vec2, to: Vec2) => number;
  /** Its fallen heroes. */
  readonly graves: GameState['graves'];
  /** Whether `hero` could cast `ability` at `target` from where it stands. */
  readonly castInRange: (hero: UnitInstance, ability: AbilityId, target: CastTarget) => boolean;
  /** Whether `owner` is an enemy still in the game (monsters are). */
  readonly isEnemy: (owner: PlayerId | null) => boolean;
  /** The point `distance` along the way its units would walk from `from` to `to`. */
  readonly alongRoute: (from: Vec2, to: Vec2, distance: number) => Vec2;
  /**
   * The legs of a long march (map knowledge): on a sea map over the necks on the way,
   * otherwise around the inner square (`marchLegs`).
   */
  readonly marchLegs: (from: Vec2, to: Vec2) => Vec2[];
  /**
   * How much farther than the straight line it is at least to walk from `a` to `b`
   * because the sea lies between them (map knowledge; 0 on a map without a sea).
   */
  readonly seaDetour: (a: Vec2, b: Vec2) => number;
  /** Whether `b` is out of reach from `a` but for the long way round the sea. */
  readonly acrossSea: (a: Vec2, b: Vec2) => boolean;
  /** Whether (x, z) is in its side's sight right now. */
  readonly sees: (point: Vec2) => boolean;
  /** The kind of tree or rock with decoration id `id` (map knowledge). */
  readonly nodeKind: (id: number) => DecorationKind | undefined;
  /**
   * Trees or rocks with something left within `radius` of `center` that its serfs can walk
   * up to, nearest first, up to `limit` of those `accept` lets through. Only those within
   * `AI_RULES.farGatherRadius` of its Town Hall: its own surroundings.
   */
  readonly nodesAround: (
    kind: DecorationKind,
    center: Vec2,
    radius: number,
    limit: number,
    accept?: (node: Decoration) => boolean,
  ) => Decoration[];
}

/** A shrine as a computer player knows it. */
export interface AiShrine extends Vec2 {
  readonly id: EntityId;
  readonly owner: PlayerId | null;
  /** Whether its own side holds it. */
  readonly ours: boolean;
}

/** The entries of `records` that belong to one of `buildings`. */
const pickOwn = <T>(
  records: Readonly<Record<number, T>>,
  buildings: readonly BuildingInstance[],
): Readonly<Record<number, T>> =>
  Object.fromEntries(
    buildings.flatMap((b) => {
      const record = records[b.id];
      return record === undefined ? [] : [[b.id, record]];
    }),
  );

/**
 * `player`'s knowledge of `state`. Only what is in sight now is taken from the fog of
 * war: the vision's memory (explored ground, last-seen buildings) depends on how long
 * the context has run, so a restarted match could decide differently. `ctx` must be
 * synced with `state`.
 */
/**
 * The deposits computer players know of: all of the map's, except the ore inside a cave
 * (they don't mine or fight there yet: a later step). The array keeps the map's own order,
 * so a map without a cave gets the very same array and its memory by index is unchanged.
 */
function aiDeposits(world: SimWorld): readonly DepositDefinition[] {
  const { cave } = world;
  if (!cave) return world.deposits;
  return world.deposits.filter((d) => caveZoneAt(cave, d.x, d.z) === null);
}

export function aiKnowledge(ctx: SimContext, state: GameState, player: PlayerId): AiKnowledge {
  const vision = ensureVision(ctx, player, state);
  updateVision(vision, state);
  const view = viewOf(ctx.world, state, vision);
  const units: UnitInstance[] = [];
  const allyUnits: UnitInstance[] = [];
  const enemyUnits: UnitInstance[] = [];
  for (const unit of view.units) {
    if (!isAlive(unit) || unit.ownerId === null) continue;
    if (unit.ownerId === player) units.push(unit);
    else if (areAllies(state.teams, player, unit.ownerId)) allyUnits.push(unit);
    else enemyUnits.push(unit);
  }
  const buildings = view.buildings.filter((b) => b.ownerId === player);
  const faction = factionOf(state, player);
  const townHall =
    buildings.find((b) => isBuildingRole(faction, 'hall', b.type) && b.status === 'complete') ??
    null;

  /** Whether a serf can get close enough to `node` to work on it. */
  const reachable = (node: Decoration) => {
    const cell = nearestWalkableCell(ctx.nav, node.x, node.z, player);
    if (cell < 0) return false;
    const regions = ctx.regions(player);
    if (regions.of[cell] !== regions.main) return false;
    const at = cellCenterOf(ctx.nav, cell % ctx.nav.cols, Math.floor(cell / ctx.nav.cols));
    return dmath.hypot(at.x - node.x, at.z - node.z) <= gatherReach(node);
  };

  return {
    player,
    faction,
    tick: state.tick,
    stock: stockOf(state, player),
    market: marketOf(state.market, player),
    population: populationOf(state, player),
    units,
    allyUnits,
    enemyUnits,
    buildings,
    otherBuildings: view.buildings.filter((b) => b.ownerId !== player && buildingSeen(vision, b)),
    townHall,
    construction: view.construction,
    buildingDamage: view.buildingDamage,
    deposits: aiDeposits(ctx.world),
    mapSize: ctx.world.map.size,
    startSlots: startSlotsOf(ctx.world.map),
    shrines: Object.entries(view.shrines).flatMap(([id, shrine]): AiShrine[] => {
      const building = state.buildings.find((b) => b.id === Number(id));
      if (!building) return [];
      const { owner } = shrine;
      const ours = owner !== null && areAllies(state.teams, player, owner);
      return [{ id: building.id, x: building.x, z: building.z, owner, ours }];
    }),
    research: researchOf(view.research, player),
    researchState: view.research,
    training: view.training,
    upgrades: pickOwn(view.upgrades, buildings),
    wallRoom: (building, from, to) => {
      const plan = planWall(ctx.world, state, building, from, to, ctx.heights);
      const fresh = plan.segments.filter((segment) => segment.status === 'ok');
      if (fresh.length === 0) return 0;
      const cut = findCutOff(ctx, state, player, building, fresh);
      return cut.units > 0 || cut.sites > 0 ? 0 : fresh.length;
    },
    graves: view.graves.filter((g) => g.ownerId === player),
    castInRange: (hero, ability, target) =>
      castInRange(state.teams, hero, ability, target, state.buildings),
    isEnemy: (owner) =>
      owner !== null &&
      state.outcome[owner]?.result !== 'lost' &&
      areEnemies(state.teams, player, owner),
    alongRoute: (from, to, distance) => {
      if (dmath.hypot(to.x - from.x, to.z - from.z) <= distance) return { x: to.x, z: to.z };
      const route = ctx.paths.findPath(from, to, { passer: player });
      let at: Vec2 = from;
      let left = distance;
      for (const point of route.waypoints) {
        const step = dmath.hypot(point.x - at.x, point.z - at.z);
        if (step >= left) {
          const share = left / step;
          return { x: at.x + (point.x - at.x) * share, z: at.z + (point.z - at.z) * share };
        }
        left -= step;
        at = point;
      }
      // No way that long (cut off by walls): straight for the target, to break through.
      return { x: to.x, z: to.z };
    },
    marchLegs: (from, to) =>
      seaMarchLegs(ctx.sea, ctx.nav, from, to) ?? marchLegs(from, to, ctx.world.map.size),
    seaDetour: (a, b) => seaDetour(ctx.sea, ctx.nav, a, b),
    acrossSea: (a, b) => seaDetour(ctx.sea, ctx.nav, a, b) >= COMBAT_RULES.seaDetour,
    sees: (point) => isVisible(vision, point.x, point.z),
    nodeKind: (id) => nodeById(ctx.world, id)?.kind,
    nodesAround: (kind, center, radius, limit, accept = () => true) => {
      if (!townHall) return [];
      const reach = AI_RULES.farGatherRadius ** 2;
      const found: Decoration[] = [];
      for (const node of nodesNear(ctx.world, state.resourceNodes, kind, center, radius)) {
        if (found.length >= limit) break;
        const home = (node.x - townHall.x) ** 2 + (node.z - townHall.z) ** 2 <= reach;
        if (home && accept(node) && reachable(node)) found.push(node);
      }
      return found;
    },
  };
}
