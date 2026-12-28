import {
  DEFAULT_FACTION,
  PLAYER_COLOR_IDS,
  type AiDifficultyId,
  type AiPersonalityId,
  type FactionId,
  type PlayerColorId,
} from '@roe/game-data';
import { MAX_PLAYERS } from '@roe/shared';

/** One seat of the skirmish setup screen. The first is the human player. */
export interface SeatForm {
  open: boolean;
  faction: FactionId;
  difficulty: AiDifficultyId;
  personality: AiPersonalityId;
  team: number;
  color: PlayerColorId;
}

/** You and one Normal opponent; the other seats closed. */
export const defaultSeats = (): SeatForm[] =>
  Array.from({ length: MAX_PLAYERS }, (_, i) => ({
    open: i < 2,
    faction: DEFAULT_FACTION,
    difficulty: 'normal',
    personality: 'balanced',
    team: i + 1,
    color: PLAYER_COLOR_IDS[i] ?? 'blue',
  }));

/**
 * The seats with seat `index` changed. Colors stay different: whoever had the color a
 * seat takes gets that seat's old one.
 */
export function changeSeat(
  seats: readonly SeatForm[],
  index: number,
  change: Partial<SeatForm>,
): SeatForm[] {
  const old = seats[index];
  if (!old) return [...seats];
  return seats.map((seat, i) => {
    if (i === index) return { ...seat, ...change };
    return change.color && seat.color === change.color ? { ...seat, color: old.color } : seat;
  });
}

/** Why the match can't start, or null. `room`: how many start slots the map has. */
export function formIssue(seats: readonly SeatForm[], room: number = MAX_PLAYERS): string | null {
  const open = seats.filter((s) => s.open);
  if (open.length < 2) return 'Add at least one opponent.';
  if (open.length > room) return `This map has room for ${room} players: close a seat.`;
  if (new Set(open.map((s) => s.team)).size < 2) {
    return 'Put at least one player on another team.';
  }
  return null;
}

/** The map a new skirmish is on unless the player picks another: Four Corners. */
export const DEFAULT_SKIRMISH_MAP = 'skirmish';

/**
 * The address of a skirmish on map `mapId` (a `SKIRMISH_MAPS` id) with these seats (what
 * `matchFromQuery` reads).
 */
export function skirmishQuery(
  seats: readonly SeatForm[],
  seed: number,
  mapId: string = DEFAULT_SKIRMISH_MAP,
  neutralRaids = false,
): string {
  const open = seats.filter((s) => s.open);
  const list = (values: readonly (string | number)[]) => values.join(',');
  const opponents = open.slice(1);
  const params = [
    `map=${encodeURIComponent(mapId)}`,
    `teams=${list(open.map((s) => s.team))}`,
    `colors=${list(open.map((s) => s.color))}`,
    // Left out while everyone is Human (the address stays what it was).
    ...(open.every((s) => s.faction === DEFAULT_FACTION)
      ? []
      : [`factions=${list(open.map((s) => s.faction))}`]),
    `difficulty=${list(opponents.map((s) => s.difficulty))}`,
    `personality=${list(opponents.map((s) => s.personality))}`,
    `seed=${seed}`,
    ...(neutralRaids ? ['waves=on'] : []),
  ];
  return `?${params.join('&')}`;
}
