import type { PlayerId } from '@roe/shared';
import { areEnemies, type SimEvent, type Teams } from '@roe/sim';

export type HitEvent = Extract<SimEvent, { kind: 'hit' }>;

/**
 * The hits among `events` that are the player's fighting: dealt to an enemy or taken
 * from one, by or on a unit or a building. Burning isn't fighting: it ticks on after
 * the fight, for each unit it caught.
 */
export const ownCombatHits = (
  events: readonly SimEvent[],
  player: PlayerId,
  teams: Teams,
): HitEvent[] =>
  events.filter(
    (event): event is HitEvent =>
      event.kind === 'hit' &&
      event.source !== 'burn' &&
      (event.attackerOwner === player || event.targetOwner === player) &&
      areEnemies(teams, event.attackerOwner, event.targetOwner),
  );
