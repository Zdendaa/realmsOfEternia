import type { CombatRules } from '@roe/game-data';

/**
 * Tells a fight from stray hits: enough hits close together, and not all at one moment
 * (one bursting shot catching a group is a single blow).
 */
export function isFight(
  hits: readonly { at: number }[],
  now: number,
  rules: CombatRules['start'],
): boolean {
  const recent = hits.filter((hit) => now - hit.at < rules.windowMs);
  if (recent.length < rules.hits) return false;
  const times = recent.map((hit) => hit.at);
  return Math.max(...times) - Math.min(...times) >= rules.spreadMs;
}
