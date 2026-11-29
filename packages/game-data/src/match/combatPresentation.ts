/**
 * How the player's own fighting is shown and heard (presentation only: no rule of the
 * game reads this). Used by the battle music and by the fight markers on the minimap.
 */
export const COMBAT_PRESENTATION = {
  /** What makes hits a fight: this many within the window, spread over time. */
  start: { hits: 3, windowMs: 4000, spreadMs: 500 },
  markers: {
    /** Hits this close to a marked fight belong to it. */
    mergeDistance: 14,
    /** A marker stays this long after its last hit... */
    lingerMs: 5000,
    /** ...fading over the last part. */
    fadeMs: 1500,
    maxMarkers: 8,
  },
} as const satisfies CombatRules;

export interface CombatRules {
  start: { hits: number; windowMs: number; spreadMs: number };
  markers: { mergeDistance: number; lingerMs: number; fadeMs: number; maxMarkers: number };
}
