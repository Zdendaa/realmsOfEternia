import { DEFAULT_FACTION, type FactionId } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import type { GameState } from '../state/gameState.js';

/**
 * The faction `player` plays. Every seat is Human until a seat can name its faction (Phase
 * 9b.3, which makes this read the match setup that the state will carry); the computer
 * players already ask through here, so that step changes one function.
 */
export function factionOf(_state: Pick<GameState, 'teams'>, _player: PlayerId): FactionId {
  return DEFAULT_FACTION;
}
