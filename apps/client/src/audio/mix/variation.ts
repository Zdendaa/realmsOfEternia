/** How far a repeated sound's pitch and loudness wander, either way. */
export const PITCH_JITTER = 0.04;
export const GAIN_JITTER_DB = 1.5;

export const dbToGain = (db: number) => 10 ** (db / 20);

/**
 * The next of `count` variants: any but the `last` one. `random` is in [0, 1). Cosmetic
 * randomness of the client: the simulation never sees it.
 */
export function pickVariant(count: number, last: number | undefined, random: number): number {
  if (count <= 1) return 0;
  if (last === undefined || last >= count) return Math.floor(random * count);
  const index = Math.floor(random * (count - 1));
  return index >= last ? index + 1 : index;
}

/** A value in [-spread, spread] from `random` in [0, 1). */
export const jitter = (spread: number, random: number) => (random * 2 - 1) * spread;
