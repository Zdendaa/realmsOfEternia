import {
  prerequisitesOf,
  RESEARCH_RULES,
  researchesAt,
  TECHNOLOGIES,
  type TechId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type PlayerId } from '@roe/shared';
import type { BuildingInstance } from '../state/gameState.js';

/**
 * One player's research. `done` is kept for the rest of the game (in the order it was
 * finished). `queue` waits at the player's Library: its first technology is in research
 * and is done on tick `readyAt`; each was paid when queued. Changes only when a
 * technology is queued, cancelled or finished, never while one is researched.
 */
export interface PlayerResearch {
  done: readonly TechId[];
  queue: readonly TechId[];
  readyAt: number;
}

/** Research by player; a player without an entry has researched nothing. */
export type ResearchState = Readonly<Record<PlayerId, PlayerResearch>>;

export const NO_RESEARCH: PlayerResearch = Object.freeze({ done: [], queue: [], readyAt: 0 });

export const researchOf = (research: ResearchState, player: PlayerId | null): PlayerResearch =>
  (player !== null ? research[player] : undefined) ?? NO_RESEARCH;

/** Whether `player` has finished researching `tech`. */
export const hasResearched = (
  research: ResearchState,
  player: PlayerId | null,
  tech: TechId,
): boolean => researchOf(research, player).done.includes(tech);

/**
 * Whether something that needs `requires` (a building's or unit's) is available to
 * `player`: always when it needs nothing.
 */
export const isUnlocked = (
  research: ResearchState,
  player: PlayerId | null,
  requires: TechId | undefined,
): boolean => requires === undefined || hasResearched(research, player, requires);

/** Ticks `tech` takes once it is first in the queue (at least 1). */
export const researchTicks = (tech: TechId): number =>
  Math.max(1, Math.round(TECHNOLOGIES[tech].researchTime * SIMULATION_TICK_RATE));

/** Why a technology can't be queued. */
export type ResearchIssue =
  /** Already researched. */
  | 'researched'
  /** Already in the queue. */
  | 'alreadyQueued'
  /** A technology it needs is neither researched nor queued before it. */
  | 'needsResearch'
  /** The queue is full. */
  | 'researchQueueFull';

/**
 * What stands in the way of queuing `tech` (the queue and the tree; the building and the
 * cost are checked by the caller). A prerequisite queued ahead of it counts.
 */
export function researchIssues(current: PlayerResearch, tech: TechId): ResearchIssue[] {
  if (current.done.includes(tech)) return ['researched'];
  if (current.queue.includes(tech)) return ['alreadyQueued'];
  const issues: ResearchIssue[] = [];
  const known = (t: TechId) => current.done.includes(t) || current.queue.includes(t);
  if (!prerequisitesOf(tech).every(known)) issues.push('needsResearch');
  if (current.queue.length >= RESEARCH_RULES.queueLimit) issues.push('researchQueueFull');
  return issues;
}

/** `current` with `tech` queued; into an empty queue it starts now. */
export function enqueueResearch(
  current: PlayerResearch,
  tech: TechId,
  tick: number,
): PlayerResearch {
  if (current.queue.length === 0) {
    return { ...current, queue: [tech], readyAt: tick + researchTicks(tech) };
  }
  return { ...current, queue: [...current.queue, tech] };
}

/**
 * `current` without the technology at `index` and every later one that needs it (directly
 * or through another removed one): they could no longer be researched. Returns the new
 * record and what was removed (to refund). Cancelling the one in research starts the
 * next one from scratch.
 */
export function cancelResearchAt(
  current: PlayerResearch,
  index: number,
  tick: number,
): { research: PlayerResearch; removed: TechId[] } {
  const cancelled = current.queue[index];
  if (cancelled === undefined) return { research: current, removed: [] };
  const removed: TechId[] = [cancelled];
  const queue: TechId[] = current.queue.slice(0, index);
  for (const tech of current.queue.slice(index + 1)) {
    if (prerequisitesOf(tech).some((p) => removed.includes(p))) removed.push(tech);
    else queue.push(tech);
  }
  const next = queue[0];
  const readyAt = index === 0 && next !== undefined ? tick + researchTicks(next) : current.readyAt;
  return { research: { ...current, queue, readyAt }, removed };
}

/**
 * Finishes the research that is due and starts the next queued one. A player without a
 * complete Library loses its queue (paid for, like a tower upgrade whose tower falls);
 * what is researched stays. Players in key order (the same on every machine). Returns
 * the same object when nothing changed, and who finished what this tick.
 */
export function progressResearch(
  buildings: readonly BuildingInstance[],
  research: ResearchState,
  tick: number,
): { research: ResearchState; finished: { player: PlayerId; tech: TechId }[] } {
  const finished: { player: PlayerId; tech: TechId }[] = [];
  const busy = Object.keys(research).filter((p) => (research[p]?.queue.length ?? 0) > 0);
  if (busy.length === 0) return { research, finished };
  let libraries: Set<PlayerId> | null = null;
  const hasLibrary = (player: PlayerId) => {
    libraries ??= new Set(
      buildings
        .filter((b) => b.status === 'complete' && b.ownerId !== null && researchesAt(b.type))
        .map((b) => b.ownerId as PlayerId),
    );
    return libraries.has(player);
  };
  let next: Record<PlayerId, PlayerResearch> | null = null;
  for (const player of busy.sort()) {
    const current = research[player] as PlayerResearch;
    let changed: PlayerResearch | null = null;
    if (!hasLibrary(player)) {
      changed = { ...current, queue: [] };
    } else if (tick >= current.readyAt) {
      const [tech, ...rest] = current.queue as [TechId, ...TechId[]];
      const following = rest[0];
      changed = {
        done: [...current.done, tech],
        queue: rest,
        readyAt: following === undefined ? current.readyAt : tick + researchTicks(following),
      };
      finished.push({ player, tech });
    }
    if (changed) next = { ...(next ?? research), [player]: changed };
  }
  return { research: next ?? research, finished };
}

/** Ticks of research done and the total, for the one in research (progress bars). */
export function researchProgress(current: PlayerResearch, tick: number) {
  const tech = current.queue[0];
  if (tech === undefined) return null;
  const total = researchTicks(tech);
  return { tech, done: Math.min(total, Math.max(0, total - (current.readyAt - tick))), total };
}
