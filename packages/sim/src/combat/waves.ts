import { isHallBuilding, isUnitKind, type UnitKind } from '@roe/game-data';
import type { EntityId, TriggerAction, Vec2 } from '@roe/shared';
import { nearestWalkablePoint, type NavGrid } from '../nav/navGrid.js';
import type { BuildingInstance } from '../state/gameState.js';
import { createUnit, type UnitInstance } from '../state/units.js';
import { formationOffsets, moveTo } from '../units/orders.js';
import { MONSTER_PLAYER } from './hostility.js';
import { dmath } from '@roe/shared';

type Wave = Extract<TriggerAction, { type: 'wave' }>;

/** Where a wave marches: the player Town Hall nearest to its spawn, else the map center. */
function waveTarget(from: Vec2, buildings: readonly BuildingInstance[]): Vec2 {
  let best: BuildingInstance | null = null;
  let bestSq = Infinity;
  for (const b of buildings) {
    if (!isHallBuilding(b.type) || b.ownerId === null || b.ownerId === MONSTER_PLAYER) continue;
    const sq = (b.x - from.x) ** 2 + (b.z - from.z) ** 2;
    // Buildings are in id order, so the first of equally near ones wins.
    if (sq < bestSq) {
      best = b;
      bestSq = sq;
    }
  }
  return best ? { x: best.x, z: best.z } : { x: 0, z: 0 };
}

/** What a wave is made of: its unit kinds, one entry per unit. */
const kindsOf = (wave: Wave) =>
  wave.units.flatMap(({ unit, count }) =>
    isUnitKind(unit) ? Array.from({ length: count }, () => unit) : [],
  );

/**
 * Puts the monsters `kinds` around `at`, every unit attack-moving to `target` (they fight
 * units and buildings on the way, and keep fighting what they see once there). New units
 * are appended to `units`; returns the next free entity id.
 */
function spawnAndSend(
  kinds: readonly UnitKind[],
  at: Vec2,
  target: Vec2,
  units: UnitInstance[],
  nextEntityId: EntityId,
): EntityId {
  const spawn = formationOffsets(kinds.length);
  const arrive = formationOffsets(kinds.length);
  let next = nextEntityId;
  kinds.forEach((kind, i) => {
    const offset = spawn[i] ?? { x: 0, z: 0 };
    const goalOffset = arrive[i] ?? { x: 0, z: 0 };
    const goal = { x: target.x + goalOffset.x, z: target.z + goalOffset.z };
    const unit = createUnit(next++, kind, MONSTER_PLAYER, {
      x: at.x + offset.x * 1.3,
      z: at.z + offset.z * 1.3,
    });
    units.push(
      unit.combat
        ? { ...unit, task: { kind: 'attackMove', ...goal }, movement: moveTo(goal) }
        : unit,
    );
  });
  return next;
}

/**
 * Spawns a point `wave` for the monsters around its point, going for the nearest player
 * Town Hall. Unknown unit kinds are skipped. New units are appended to `units`; returns the
 * next free entity id.
 */
export function sendWave(
  wave: Wave,
  buildings: readonly BuildingInstance[],
  units: UnitInstance[],
  nextEntityId: EntityId,
): EntityId {
  if (wave.perStart) return sendWavesToHalls(wave, buildings, units, nextEntityId, null);
  const at = { x: wave.x, z: wave.z };
  return spawnAndSend(kindsOf(wave), at, waveTarget(at, buildings), units, nextEntityId);
}

/** Angles tried, in degrees from straight toward the middle, when that spot is water or rock. */
const SPAWN_TURNS = [0, 30, -30, 60, -60, 90, -90, 135, -135, 180];

/**
 * Where a wave at `hall` appears: `distance` from it toward the middle of the map, turned
 * aside until that is open ground (on a map with a sea the straight line may be water).
 */
export function waveSpawnPoint(hall: Vec2, distance: number, nav: NavGrid | null): Vec2 {
  const length = dmath.hypot(hall.x, hall.z);
  const base = length < 1 ? Math.PI / 2 : dmath.atan2(-hall.z, -hall.x);
  for (const turn of SPAWN_TURNS) {
    const angle = base + (turn * Math.PI) / 180;
    const point = {
      x: Math.round(hall.x + dmath.cos(angle) * distance),
      z: Math.round(hall.z + dmath.sin(angle) * distance),
    };
    if (!nav) return point;
    const open = nearestWalkablePoint(nav, point.x, point.z, null, 3);
    if (open && dmath.hypot(open.x - point.x, open.z - point.z) < 3) return open;
  }
  return { x: hall.x, z: hall.z };
}

/**
 * One wave at every player Town Hall standing: the same monsters for each, spawned
 * `distance` toward the middle of the map, all going for that hall. Halls in building id
 * order, so every machine spawns in the same order.
 */
export function sendWavesToHalls(
  wave: Wave,
  buildings: readonly BuildingInstance[],
  units: UnitInstance[],
  nextEntityId: EntityId,
  nav: NavGrid | null,
): EntityId {
  if (!wave.perStart) return nextEntityId;
  const kinds = kindsOf(wave);
  let next = nextEntityId;
  for (const hall of buildings) {
    if (!isHallBuilding(hall.type) || hall.ownerId === null || hall.ownerId === MONSTER_PLAYER) {
      continue;
    }
    const at = waveSpawnPoint(hall, wave.perStart.distance, nav);
    next = spawnAndSend(kinds, at, { x: hall.x, z: hall.z }, units, next);
  }
  return next;
}
