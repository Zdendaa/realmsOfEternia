import { CAVE_RULES, combatOf, isHallBuilding } from '@roe/game-data';
import type { PlayerId, Vec2 } from '@roe/shared';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import type { Hits } from '../combat/damage.js';
import type { BuildingInstance } from '../state/gameState.js';
import { IDLE, type UnitInstance } from '../state/units.js';
import { moveTo } from '../units/orders.js';
import type { SimWorld } from '../world/createWorld.js';
import { minerNoise, stepNoise } from './noise.js';
import type { CaveState, DragonState } from './state.js';
import { dmath } from '@roe/shared';

const distance = (a: Vec2, b: Vec2) => dmath.hypot(a.x - b.x, a.z - b.z);

/** The Town Hall of `player` the dragon goes for: the first (lowest id) they have. */
const hallOf = (buildings: readonly BuildingInstance[], player: PlayerId) =>
  buildings.find((b) => isHallBuilding(b.type) && b.ownerId === player) ?? null;

/**
 * Whom the dragon hunts: the loudest digger that still has a Town Hall (ties: the first in
 * player-id order). When nobody has dug (it was woken by a blow), whoever hit it, else the
 * nearest player's unit's owner; with no one left to hunt, null.
 */
function chooseTarget(
  cave: CaveState,
  buildings: readonly BuildingInstance[],
  units: readonly UnitInstance[],
  dragon: UnitInstance,
  hitBy: PlayerId | null,
  not: PlayerId | null,
): PlayerId | null {
  const players = [
    ...new Set(
      buildings
        .filter((b) => isHallBuilding(b.type) && b.ownerId !== null && b.ownerId !== not)
        .map((b) => b.ownerId as PlayerId),
    ),
  ].sort();
  if (players.length === 0) return null;
  let best: PlayerId | null = null;
  let loudest = 0;
  for (const player of players) {
    const noise = cave.byPlayer[player] ?? 0;
    if (noise > loudest) {
      best = player;
      loudest = noise;
    }
  }
  if (best !== null) return best;
  if (hitBy !== null && players.includes(hitBy)) return hitBy;
  let nearest: PlayerId | null = null;
  let nearestSq = Infinity;
  for (const unit of units) {
    if (unit.ownerId === null || unit.ownerId === MONSTER_PLAYER || unit.diedAt !== null) continue;
    if (!players.includes(unit.ownerId)) continue;
    const sq = (unit.x - dragon.x) ** 2 + (unit.z - dragon.z) ** 2;
    if (sq < nearestSq) {
      nearest = unit.ownerId;
      nearestSq = sq;
    }
  }
  return nearest ?? players[0] ?? null;
}

/** Sends the dragon at its target's Town Hall, fighting everything on the way (a wave's order). */
function setOut(dragon: UnitInstance, hall: Vec2): void {
  const goal = { x: hall.x, z: hall.z };
  dragon.task = { kind: 'attackMove', ...goal };
  dragon.movement = moveTo(goal);
}

/** Sends the dragon home, ignoring enemies (a plain move). */
function sendHome(dragon: UnitInstance, lair: Vec2): void {
  dragon.task = { kind: 'move', x: lair.x, z: lair.z };
  dragon.movement = moveTo(lair);
  if (dragon.combat) dragon.combat = { ...dragon.combat, targetId: null, anchor: null };
}

/**
 * One tick of the cave: the miners' noise (gain and decay), the countdown and the dragon's
 * cycle (see `docs/phase-9c-c5-design.md`): asleep → awake (the noise stayed over the wake
 * level for the countdown, or a blow woke it) → returning (nothing left to do, or the
 * rampage's time is up) → asleep again with the noise spent; slain for good when it dies.
 * `units` are the tick's working copies, after the hits: the dragon's task, route and
 * flags are changed in place. `before` is the dragon as the tick began (to see a blow).
 * Returns the cave's next state.
 */
export function updateCave(
  world: SimWorld,
  cave: CaveState,
  tick: number,
  before: UnitInstance | undefined,
  buildings: readonly BuildingInstance[],
  units: UnitInstance[],
  hits: Hits,
): CaveState {
  if (cave.dragon.mode === 'slain') return cave;
  const lair = world.cave?.lair;
  const dragon = units.find((u) => u.id === cave.dragonId);
  if (!lair || !dragon) return cave;

  if (dragon.diedAt !== null) {
    // Killed this tick (or just before): the hoard is paid by the bounty rules; the noise ends.
    return {
      ...cave,
      noise: 0,
      byPlayer: {},
      trembling: false,
      dragon: { mode: 'slain', by: hits.killerOf(dragon.id), at: tick },
    };
  }

  const gains = minerNoise(world, buildings, units);
  const { noise, byPlayer } = stepNoise(cave, gains);
  let trembling = cave.trembling;
  if (!trembling && noise >= CAVE_RULES.tremble) trembling = true;
  else if (trembling && noise < CAVE_RULES.trembleReset) trembling = false;
  const next = { ...cave, noise, byPlayer, trembling };

  const state = cave.dragon;
  let dragonState: DragonState = state;
  switch (state.mode) {
    case 'asleep': {
      const stir = noise >= CAVE_RULES.wake ? state.stir + 1 : Math.max(0, state.stir - 1);
      const hit = before !== undefined && dragon.health < before.health;
      if (stir >= CAVE_RULES.stirTicks || hit) {
        const target = chooseTarget(next, buildings, units, dragon, hits.killerOf(dragon.id), null);
        const hall = target === null ? null : hallOf(buildings, target);
        delete dragon.asleep;
        if (target !== null && hall) {
          setOut(dragon, hall);
          dragonState = { mode: 'awake', target, since: tick, quietSince: null };
        } else {
          // Nobody left to hunt: it is up, and goes straight home to sleep again.
          sendHome(dragon, lair);
          dragonState = { mode: 'returning' };
        }
      } else {
        dragonState = { mode: 'asleep', stir };
        // Asleep it heals, so chipping at it between wake-ups gets nowhere.
        const full = combatOf('dragon').health;
        if (dragon.health < full) {
          dragon.health = Math.min(full, dragon.health + Math.ceil(full / CAVE_RULES.healTicks));
        }
      }
      break;
    }
    case 'awake': {
      let target: PlayerId | null = state.target;
      let hall = hallOf(buildings, target);
      let retargeted = false;
      if (!hall) {
        target = chooseTarget(next, buildings, units, dragon, null, state.target);
        hall = target === null ? null : hallOf(buildings, target);
        retargeted = true;
      }
      if (!target || !hall || tick - state.since >= CAVE_RULES.rampageTicks) {
        sendHome(dragon, lair);
        dragonState = { mode: 'returning' };
        break;
      }
      if (retargeted) setOut(dragon, hall);
      // Nothing to do: standing at its goal with no enemy in reach.
      const idle = dragon.task.kind === 'idle' && dragon.combat?.targetId === null;
      const quietSince = idle ? (state.quietSince ?? tick) : null;
      if (quietSince !== null && tick - quietSince >= CAVE_RULES.quietTicks) {
        sendHome(dragon, lair);
        dragonState = { mode: 'returning' };
        break;
      }
      dragonState = { mode: 'awake', target, since: state.since, quietSince };
      break;
    }
    case 'returning': {
      if (distance(dragon, lair) <= CAVE_RULES.homeRadius) {
        dragon.asleep = true;
        dragon.task = IDLE;
        dragon.movement = null;
        if (dragon.combat) dragon.combat = { ...dragon.combat, targetId: null, anchor: null };
        // The noise is spent.
        return {
          ...next,
          noise: 0,
          byPlayer: {},
          trembling: false,
          dragon: { mode: 'asleep', stir: 0 },
        };
      }
      // Still on its way (a unit that lost its route is sent again).
      if (dragon.movement === null && dragon.task.kind !== 'move') sendHome(dragon, lair);
      break;
    }
  }
  return { ...next, dragon: dragonState };
}
