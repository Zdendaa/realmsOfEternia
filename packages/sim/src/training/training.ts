import type { UnitKind } from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId, type PlayerId } from '@roe/shared';
import { housingCapacity, populationUsed } from '../economy/population.js';
import type { BuildingInstance } from '../state/gameState.js';
import { spawnPoint } from '../state/spawn.js';
import { createUnit, type UnitInstance } from '../state/units.js';
import { atFullHealth, unitStats } from '../research/stats.js';
import type { ResearchState } from '../research/research.js';

/** Most units one building can have queued (the one in training included). */
export const TRAINING_QUEUE_LIMIT = 5;

/**
 * A training building's queue. The first unit is in training and is ready on tick
 * `readyAt`; it leaves the building once its owner has free housing (until then the queue
 * waits). Costs were paid when each unit was queued. Changes only when a unit is queued,
 * cancelled or finished, never while one trains. A unit takes as long as it took when it
 * started (`startedAt`), whatever is researched meanwhile.
 */
export interface TrainingQueue {
  queue: readonly UnitKind[];
  startedAt: number;
  readyAt: number;
}

/** `records` without the entry for `id` (a new object). */
export function withoutKey<T>(
  records: Readonly<Record<EntityId, T>>,
  id: EntityId,
): Record<EntityId, T> {
  return Object.fromEntries(Object.entries(records).filter(([key]) => Number(key) !== id));
}

/** Ticks one unit of `kind` takes `owner` to train (at least 1). */
export const trainTicks = (
  kind: UnitKind,
  research: ResearchState = {},
  owner: PlayerId | null = null,
): number =>
  Math.max(1, Math.round(unitStats(research, owner, kind).trainTime * SIMULATION_TICK_RATE));

/** How long a kind takes the queue's owner. */
type TicksOf = (kind: UnitKind) => number;

/** `queue` with `kind` appended; a unit queued into an empty queue starts training now. */
export function enqueue(
  current: TrainingQueue | undefined,
  kind: UnitKind,
  tick: number,
  ticksOf: TicksOf,
): TrainingQueue {
  if (!current || current.queue.length === 0) {
    return { queue: [kind], startedAt: tick, readyAt: tick + ticksOf(kind) };
  }
  return { ...current, queue: [...current.queue, kind] };
}

/**
 * `queue` without the unit at `index`, or null when the queue is then empty. Cancelling
 * the unit in training starts the next one from scratch.
 */
export function dequeue(
  current: TrainingQueue,
  index: number,
  tick: number,
  ticksOf: TicksOf,
): TrainingQueue | null {
  const queue = current.queue.filter((_, i) => i !== index);
  const next = queue[0];
  if (next === undefined) return null;
  if (index !== 0) return { ...current, queue };
  return { queue, startedAt: tick, readyAt: tick + ticksOf(next) };
}

/** A unit that came out of a building this tick. */
export interface Trained {
  owner: PlayerId;
  unit: UnitInstance;
  buildingId: EntityId;
}

/**
 * Finishes training where it is due: the unit appears in front of the building's
 * entrance if its owner has free housing (checked per owner, buildings in id order,
 * after this tick's workers were hired), and the next queued unit starts. Queues of
 * buildings that no longer stand complete are dropped. New units are appended to
 * `units`. Returns the training records (the same object when nothing changed) and the
 * next free entity id.
 */
export function progressTraining(
  buildings: readonly BuildingInstance[],
  training: Readonly<Record<EntityId, TrainingQueue>>,
  units: UnitInstance[],
  tick: number,
  nextEntityId: EntityId,
  research: ResearchState,
): {
  training: Readonly<Record<EntityId, TrainingQueue>>;
  nextEntityId: EntityId;
  /** The units that came out this tick, with their owners. */
  trained: Trained[];
} {
  const trained: Trained[] = [];
  const ids = Object.keys(training);
  if (ids.length === 0) return { training, nextEntityId, trained };
  const byId = new Map(buildings.map((b) => [b.id, b]));
  const freeHousing = new Map<PlayerId, number>();
  const free = (owner: PlayerId) => {
    let value = freeHousing.get(owner);
    if (value === undefined) {
      value = housingCapacity(buildings, owner) - populationUsed(units, owner);
      freeHousing.set(owner, value);
    }
    return value;
  };

  let next = nextEntityId;
  // Copied on the first change, so an unchanged tick keeps the same object.
  const result: { records: Record<EntityId, TrainingQueue> | null } = { records: null };
  const update = (id: EntityId, value: TrainingQueue | null) => {
    const records = result.records ?? training;
    result.records = value ? { ...records, [id]: value } : withoutKey(records, id);
  };
  // Building ids in ascending order: the same order on every machine.
  for (const id of ids.map(Number).sort((a, b) => a - b)) {
    const current = training[id] as TrainingQueue;
    const building = byId.get(id);
    if (!building || building.status !== 'complete' || building.ownerId === null) {
      update(id, null);
      continue;
    }
    const kind = current.queue[0];
    if (kind === undefined || tick < current.readyAt) continue;
    const owner = building.ownerId;
    if (free(owner) <= 0) continue;
    freeHousing.set(owner, free(owner) - 1);
    const unit = atFullHealth(research, createUnit(next, kind, owner, spawnPoint(building, next)));
    units.push(unit);
    trained.push({ owner, unit, buildingId: id });
    next++;
    update(
      id,
      dequeue(current, 0, tick, (k) => trainTicks(k, research, owner)),
    );
  }
  return { training: result.records ?? training, nextEntityId: next, trained };
}

/** Ticks of training left for the unit in training, and the total (for progress bars). */
export function trainingProgress(queue: TrainingQueue, tick: number) {
  if (queue.queue.length === 0) return null;
  const total = queue.readyAt - queue.startedAt;
  return { done: Math.min(total, Math.max(0, total - (queue.readyAt - tick))), total };
}
