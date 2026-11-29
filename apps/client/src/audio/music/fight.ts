import type { MusicDefinition } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import { areEnemies, type SimEvent, type Teams } from '@roe/sim';

/**
 * The hits among `events` that the player dealt to an enemy or took from one. Burning
 * isn't fighting: it ticks on for each unit, so one fire tower would look like a battle.
 */
export const ownHits = (events: readonly SimEvent[], player: PlayerId, teams: Teams) =>
  events.filter(
    (event) =>
      event.kind === 'hit' &&
      event.source !== 'burn' &&
      (event.attackerOwner === player || event.targetOwner === player) &&
      areEnemies(teams, event.attackerOwner, event.targetOwner),
  ).length;

/**
 * Whether a big fight is on: heavy fighting that lasts starts it, and it stays on until
 * the player's fighting has stopped for a while. Pure: the time comes from outside.
 */
export function createFightMeter(rules: MusicDefinition['fight']) {
  let recent: { at: number; hits: number }[] = [];
  let heavySince: number | null = null;
  let lastHitAt = -Infinity;
  let fighting = false;
  return {
    note(hits: number, now: number) {
      if (hits <= 0) return;
      recent.push({ at: now, hits });
      lastHitAt = now;
    },
    isBigFight(now: number): boolean {
      recent = recent.filter((r) => now - r.at < rules.windowMs);
      const heavy = recent.reduce((sum, r) => sum + r.hits, 0) >= rules.heavyHits;
      heavySince = heavy ? (heavySince ?? now) : null;
      if (!fighting) fighting = heavySince !== null && now - heavySince >= rules.startAfterMs;
      else if (now - lastHitAt >= rules.endAfterMs) fighting = false;
      return fighting;
    },
  };
}
