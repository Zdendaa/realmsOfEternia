import { DEFAULT_FACTION, type FactionId } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import type { GameState } from '../state/gameState.js';

/**
 * The faction `player` plays: the one the match setup gave its seat (`GameState.factions`,
 * absent in an all-Human match), the Humans otherwise, and for anyone not in the match
 * (the monsters, a neutral) the Humans too, the faction every rule falls back on.
 */
export function factionOf(state: Pick<GameState, 'factions'>, player: PlayerId): FactionId {
  return state.factions?.[player] ?? DEFAULT_FACTION;
}
