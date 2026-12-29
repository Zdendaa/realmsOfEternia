/** Who won and how each player did, from the match's seats and the state. */
import { PLAYER_COLORS } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import { EMPTY_STATS, type GameState, type PlayerStats, type SeatSetup } from '@roe/sim';

type Results = Pick<GameState, 'outcome' | 'stats'>;

/** The nicknames of a network match, by player; who has none is missing. */
export type Names = Readonly<Record<PlayerId, string>>;

/** What the local player calls a seat. */
export function seatName(
  seats: readonly SeatSetup[],
  player: PlayerId,
  local: PlayerId,
  names: Names = {},
): string {
  if (player === local) return 'You';
  const seat = seats.find((s) => s.player === player);
  if (!seat) return player;
  const color = PLAYER_COLORS[seat.color].name;
  if (seat.controller.kind === 'ai') return `Computer (${color})`;
  const name = names[player];
  if (!name) return `${color} player`;
  // Two of the same name are told apart by their colors.
  const shared = seats.some((s) => s.player !== player && names[s.player] === name);
  return shared ? `${name} (${color})` : name;
}

/** Every seat has won or lost: nothing is left to fight for. */
export const matchDecided = (seats: readonly SeatSetup[], { outcome }: Results): boolean =>
  seats.every((s) => outcome[s.player] !== undefined);

/**
 * The players of the winning side, including allies who fell or gave up on the way; empty
 * when nobody has won.
 */
export function winnersOf(seats: readonly SeatSetup[], { outcome }: Results): PlayerId[] {
  const teams = new Set(
    seats.filter((s) => outcome[s.player]?.result === 'won').map((s) => s.team),
  );
  return seats.filter((s) => teams.has(s.team)).map((s) => s.player);
}

export interface ResultRow extends PlayerStats {
  seat: SeatSetup;
  name: string;
  result: 'Won' | 'Defeated' | 'Surrendered' | 'Playing';
  /** The tick the player was decided on; null: still playing. */
  at: number | null;
}

export function resultRows(
  seats: readonly SeatSetup[],
  { outcome, stats }: Results,
  local: PlayerId,
  names: Names = {},
): ResultRow[] {
  return seats.map((seat) => {
    const decided = outcome[seat.player];
    return {
      ...(stats[seat.player] ?? EMPTY_STATS),
      seat,
      name: seatName(seats, seat.player, local, names),
      result: !decided
        ? 'Playing'
        : decided.result === 'won'
          ? 'Won'
          : decided.by === 'surrender'
            ? 'Surrendered'
            : 'Defeated',
      at: decided?.at ?? null,
    };
  });
}
