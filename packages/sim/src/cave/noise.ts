import { CAVE_RULES, depositOf } from '@roe/game-data';
import { caveZoneAt, type PlayerId } from '@roe/shared';
import type { BuildingInstance } from '../state/gameState.js';
import type { UnitInstance } from '../state/units.js';
import type { SimWorld } from '../world/createWorld.js';
import type { CaveState } from './state.js';

/** Noise a value falls to in one tick with `gain` added: integers, and always dying away. */
export const decayed = (noise: number, gain: number): number =>
  Math.max(0, noise + gain - Math.ceil(noise / CAVE_RULES.decayDivisor));

/**
 * What each player's miners add this tick: every worker at a mine on the cave floor that
 * is not waiting (walking to the ore, working it, carrying it away) is a digger. Read from
 * the tick's units, so no production code knows about noise. Owners come out sorted, so
 * the result never depends on unit order.
 */
export function minerNoise(
  world: SimWorld,
  buildings: readonly BuildingInstance[],
  units: readonly UnitInstance[],
): Record<PlayerId, number> {
  const { cave } = world;
  if (!cave) return {};
  const caveMines = new Set<number>();
  for (const b of buildings) {
    if (b.status !== 'complete' || depositOf(b.type) === undefined) continue;
    if (caveZoneAt(cave, b.x, b.z) === 'floor') caveMines.add(b.id);
  }
  if (caveMines.size === 0) return {};
  const gains: Record<PlayerId, number> = {};
  for (const unit of units) {
    const task = unit.task;
    if (task.kind !== 'work' || task.phase === 'waiting' || unit.ownerId === null) continue;
    if (!caveMines.has(task.buildingId) || unit.diedAt !== null) continue;
    gains[unit.ownerId] = (gains[unit.ownerId] ?? 0) + CAVE_RULES.perMiner;
  }
  return Object.fromEntries(Object.entries(gains).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * The cave's noise after one tick: each player's own share and the cave's total take their
 * gain and decay (the total is not the sum of the shares: it decays on its own, so it
 * stays a plain integer to compare with the wake level). Players are kept in sorted
 * order; a share that has died away is dropped.
 */
export function stepNoise(
  cave: CaveState,
  gains: Readonly<Record<PlayerId, number>>,
): Pick<CaveState, 'noise' | 'byPlayer'> {
  const total = Object.values(gains).reduce((sum, g) => sum + g, 0);
  const players = [...new Set([...Object.keys(cave.byPlayer), ...Object.keys(gains)])].sort();
  const byPlayer: Record<PlayerId, number> = {};
  for (const player of players) {
    const next = decayed(cave.byPlayer[player] ?? 0, gains[player] ?? 0);
    if (next > 0) byPlayer[player] = next;
  }
  return { noise: decayed(cave.noise, total), byPlayer };
}
