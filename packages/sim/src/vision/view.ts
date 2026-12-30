import type { EntityId, PlayerId } from '@roe/shared';
import { areAllies } from '../combat/hostility.js';
import type { Projectile } from '../combat/projectiles.js';
import type { BuildingInstance, GameState, Ruin } from '../state/gameState.js';
import type { UnitInstance } from '../state/units.js';
import { IDLE } from '../state/units.js';
import type { SimWorld } from '../world/createWorld.js';
import { buildingSeen, isExplored, isVisible, type Vision } from './vision.js';

/**
 * What one player may know of the game (fog of war applied): what the multiplayer
 * server will send that player instead of the whole state, so a modified client can
 * never show hidden enemies. Built by `viewOf`.
 */
export interface PlayerView {
  readonly player: PlayerId;
  readonly tick: number;
  readonly teams: GameState['teams'];
  /** The player's and allies' units, and others' (and monsters') units in sight. */
  readonly units: readonly UnitInstance[];
  /** The player's buildings, and everyone else's as last seen (current while in sight). */
  readonly buildings: readonly BuildingInstance[];
  /**
   * Construction progress, fields and upgrades of the player's and allies' buildings;
   * training queues of the player's own only.
   */
  readonly construction: GameState['construction'];
  readonly training: GameState['training'];
  /** The player's own rally points; absent when it has none. */
  readonly rallies?: GameState['rallies'];
  readonly fields: GameState['fields'];
  readonly upgrades: GameState['upgrades'];
  /** Damage of the player's buildings and of other buildings in sight. */
  readonly buildingDamage: GameState['buildingDamage'];
  /** The player's own stock only. */
  readonly stocks: GameState['stocks'];
  /** The player's own research only. */
  readonly research: GameState['research'];
  /** The player's own Market prices only. */
  readonly market: GameState['market'];
  /** Arrows whose shooter or target is in sight. */
  readonly projectiles: readonly Projectile[];
  /** Ruins on explored ground. */
  readonly ruins: readonly Ruin[];
  /** Harvested trees and rocks on explored ground. */
  readonly resourceNodes: GameState['resourceNodes'];
  /** The player's fallen heroes, and others' graves in sight (without experience). */
  readonly graves: GameState['graves'];
  /** The player's own casts, and others' whose area is in sight. */
  readonly casts: GameState['casts'];
  /** Mission progress (public: the waves are announced). */
  readonly mission: GameState['mission'];
  /** Who holds the shrines (public: taking one is announced to everyone). */
  readonly shrines: GameState['shrines'];
  /**
   * The cave's noise and its dragon, on a map with one: the cave's noise (public), the
   * viewer's own share and the countdown to the dragon waking (from public noise), and what
   * the dragon is doing. Never another player's share, and never whom it hunts.
   */
  readonly cave?: CaveView;
}

/** What a player may know of the cave (see `PlayerView.cave`). */
export interface CaveView {
  readonly noise: number;
  readonly own: number;
  /** Ticks the noise has stayed over the wake level (0 unless the dragon sleeps). */
  readonly stir: number;
  readonly dragon: 'asleep' | 'awake' | 'returning' | 'slain';
}

/**
 * Another player's unit as the viewer may see it: where it is and what it visibly does,
 * without its route, destination or aim (they would tell what the enemy is about to
 * do).
 */
function seenFromOutside(unit: UnitInstance): UnitInstance {
  let task = unit.task.kind === 'move' || unit.task.kind === 'attackMove' ? IDLE : unit.task;
  // That a hero is casting shows; what it aims at doesn't.
  if (task.kind === 'cast') task = { ...task, target: null };
  const combat = unit.combat && {
    ...unit.combat,
    breachId: null,
    provokedBy: null,
    anchor: null,
    home: null,
  };
  const hero = unit.hero && { ...unit.hero, experience: 0, cooldowns: {}, hurtAt: null };
  return { ...unit, task, movement: null, combat, hero };
}

const pick = <T>(record: Readonly<Record<EntityId, T>>, keep: (id: EntityId) => boolean) =>
  Object.fromEntries(Object.entries(record).filter(([id]) => keep(Number(id))));

/**
 * The view of `state` for `vision.player` (`vision` must be up to date with `state`).
 * Own things are complete; everyone else's are limited to what the player sees now
 * (units, arrows, damage) or has seen (buildings as last seen, ruins, harvested nodes).
 */
export function viewOf(world: SimWorld, state: GameState, vision: Vision): PlayerView {
  const player = vision.player;
  const allied = (owner: PlayerId | null) => areAllies(state.teams, player, owner);
  const units = state.units
    .filter((u) => allied(u.ownerId) || isVisible(vision, u.x, u.z))
    .map((u) => (allied(u.ownerId) ? u : seenFromOutside(u)));
  const own = state.buildings.filter((b) => b.ownerId === player);
  const ownIds = new Set(own.map((b) => b.id));
  /** The player's and its allies' buildings: their inner state is shared. */
  const alliedIds = new Set(state.buildings.filter((b) => allied(b.ownerId)).map((b) => b.id));
  const others = [...vision.lastSeen.values()].sort((a, b) => a.id - b.id);
  const visibleBuildings = new Set(
    state.buildings.filter((b) => !ownIds.has(b.id) && buildingSeen(vision, b)).map((b) => b.id),
  );
  const visibleUnits = new Set(units.map((u) => u.id));
  const stock = state.stocks[player];
  return {
    player,
    tick: state.tick,
    units,
    buildings: [...own, ...others],
    teams: state.teams,
    construction: pick(state.construction, (id) => alliedIds.has(id)),
    training: pick(state.training, (id) => ownIds.has(id)),
    ...(state.rallies ? { rallies: pick(state.rallies, (id) => ownIds.has(id)) } : {}),
    fields: pick(state.fields, (id) => alliedIds.has(id)),
    upgrades: pick(state.upgrades, (id) => alliedIds.has(id)),
    buildingDamage: pick(
      state.buildingDamage,
      (id) => alliedIds.has(id) || visibleBuildings.has(id),
    ),
    stocks: stock ? { [player]: stock } : {},
    research: state.research[player] ? { [player]: state.research[player] } : {},
    market: state.market[player] ? { [player]: state.market[player] } : {},
    projectiles: state.projectiles.filter(
      (p) =>
        p.ownerId === player ||
        isVisible(vision, p.fromX, p.fromZ) ||
        visibleUnits.has(p.targetId) ||
        visibleBuildings.has(p.targetId),
    ),
    ruins: state.ruins.filter((r) => isExplored(vision, r.x, r.z)),
    resourceNodes: pick(state.resourceNodes, (id) => {
      const node = world.decorations[id];
      return node !== undefined && isExplored(vision, node.x, node.z);
    }),
    graves: state.graves
      .filter((g) => allied(g.ownerId) || isVisible(vision, g.x, g.z))
      .map((g) =>
        allied(g.ownerId)
          ? g
          : { ...g, state: { ...g.state, experience: 0, cooldowns: {}, hurtAt: null } },
      ),
    casts: state.casts.filter((c) => allied(c.ownerId) || isVisible(vision, c.x, c.z)),
    mission: state.mission,
    shrines: state.shrines,
    ...(state.cave
      ? {
          cave: {
            noise: state.cave.noise,
            own: state.cave.byPlayer[player] ?? 0,
            stir: state.cave.dragon.mode === 'asleep' ? state.cave.dragon.stir : 0,
            dragon: state.cave.dragon.mode,
          },
        }
      : {}),
  };
}
