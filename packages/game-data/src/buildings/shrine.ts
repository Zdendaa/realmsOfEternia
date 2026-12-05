/**
 * The Shrine of Eternia, a map landmark owned by no one at first (`BUILDINGS.shrine`).
 *
 * Capture: a side's fighting units (soldiers and heroes) within `captureRadius` of its
 * center and no one else's there fill its bar in `captureSeconds`; it is then theirs.
 * Anyone else's there with them holds it still (contested; monsters count). Another side
 * alone first drains the holder's bar (as long again), then fills it for itself. The
 * holder's units alone refill a drained bar. Allies count as one side.
 *
 * What it gives its holder, while held: `gold` every `goldSeconds`; every
 * `auraSeconds`, its heroes within `auraRadius` gain `experiencePerSecond` × that many
 * seconds of experience and its units there `healPerSecond` × that many seconds of health.
 */
export const SHRINE_RULES = {
  captureRadius: 8,
  captureSeconds: 20,
  goldSeconds: 5,
  gold: 1,
  auraRadius: 20,
  /** The heal and experience come in steps this many seconds apart. */
  auraSeconds: 5,
  healPerSecond: 1,
  experiencePerSecond: 1,
} as const;
