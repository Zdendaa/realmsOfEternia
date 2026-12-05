import type { PlayerId } from '@roe/shared';
import { areAllies } from '@roe/sim';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';

/**
 * Whether units of `owner` are the local player's or an ally's. Read per unit per frame
 * by the unit renderers (no React state), so it only looks the teams up.
 */
export function isFriendly(owner: PlayerId | null): boolean {
  if (owner === null) return false;
  if (owner === LOCAL_PLAYER) return true;
  return areAllies(useGameStore.getState().state.teams, LOCAL_PLAYER, owner);
}
