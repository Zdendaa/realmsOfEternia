import { PLAYER_COLORS } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import { LOCAL_PLAYER } from '../../state/gameStore';
import { seatOf } from '../../state/matchConfig';

/** "You", a seat's color ("Red") or "No one", for texts about who holds a shrine. */
export function playerLabel(player: PlayerId | null): string {
  if (player === null) return 'No one';
  if (player === LOCAL_PLAYER) return 'You';
  const seat = seatOf(player);
  return seat ? PLAYER_COLORS[seat.color].name : player;
}
