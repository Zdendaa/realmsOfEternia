/**
 * Fast-forward and catching up: the ticks that arrived since the last flush (one frame)
 * are played only while there are few; otherwise only the newest, so nothing piles up
 * or plays late.
 */
export const MAX_TICKS_PER_FRAME = 2;
/** From this game speed on, the world is silent (alerts and the interface stay). */
export const SILENT_WORLD_SPEED = 16;

export function ticksToPlay<T>(batches: readonly T[], gameSpeed: number): readonly T[] {
  if (gameSpeed >= SILENT_WORLD_SPEED) return [];
  if (gameSpeed > 1 || batches.length > MAX_TICKS_PER_FRAME) return batches.slice(-1);
  return batches;
}
