import { isSerfKind } from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import { isAlive, type GameState } from '@roe/sim';

/** The serfs (peons) of `player` with nothing to do, in the order they were made. */
export const idleWorkerIds = (state: GameState, player: PlayerId): EntityId[] =>
  state.units
    .filter(
      (u) => u.ownerId === player && isSerfKind(u.type) && isAlive(u) && u.task.kind === 'idle',
    )
    .map((u) => u.id);

/** The idle worker after `after` in `ids` (the first when `after` isn't among them), or null. */
export function nextIdle(ids: readonly EntityId[], after: EntityId | null): EntityId | null {
  if (ids.length === 0) return null;
  const at = after === null ? -1 : ids.indexOf(after);
  return ids[(at + 1) % ids.length] ?? null;
}
