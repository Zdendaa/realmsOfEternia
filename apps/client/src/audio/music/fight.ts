import type { CombatRules, MusicDefinition } from '@roe/game-data';
import { isFight } from '../../combat/engagement';

/**
 * Whether the player is in a fight, for the battle music: it starts as soon as hits
 * make a fight, any further hit keeps it on, and it ends once there has been none for
 * a while. After that stray hits don't bring it back: it takes a fight again. Pure: the
 * time comes from outside.
 */
export function createFightMeter(
  start: CombatRules['start'],
  { endAfterMs }: MusicDefinition['fight'],
) {
  let recent: { at: number }[] = [];
  let lastHitAt = -Infinity;
  let fighting = false;
  return {
    note(hits: number, now: number) {
      if (hits <= 0) return;
      recent = recent.filter((hit) => now - hit.at < start.windowMs);
      for (let i = 0; i < Math.min(hits, start.hits); i++) recent.push({ at: now });
      lastHitAt = now;
    },
    isFighting(now: number): boolean {
      if (!fighting) fighting = isFight(recent, now, start);
      else if (now - lastHitAt >= endAfterMs) {
        fighting = false;
        recent = [];
      }
      return fighting;
    },
  };
}
