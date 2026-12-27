import {
  isAiDifficultyId,
  isFactionId,
  skirmishMapById,
  isAiPersonalityId,
  PLAYER_COLOR_IDS,
  type AiDifficultyId,
  type AiPersonalityId,
  type PlayerColorId,
} from '@roe/game-data';
import { MAX_PLAYERS, startSlotsOf, type PlayerId } from '@roe/shared';
import type { MatchContent, MatchSetup, SeatSetup } from '@roe/sim';
import { PROTOTYPE } from './matchContents';

// Pure: no page, no storage (tested in Node).

/**
 * The human's id in a single-player match. A match with several humans names them by seat
 * instead (`humanPlayerId`).
 */
export const SOLO_PLAYER: PlayerId = 'local';

/** The id of the human in seat `index` (0-based) when a match has several humans. */
export const humanPlayerId = (index: number): PlayerId => `p${index + 1}`;

/** The computer player in seat `index` (1-based among the others). */
export const aiPlayerId = (index: number): PlayerId => `ai-${index}`;

export interface MatchConfig extends MatchContent {
  setup: MatchSetup;
  /** The player this page plays; commands never carry it, the receiver attaches it. */
  local: PlayerId;
}

const DEFAULT_SEED = 1;

const localSeat: SeatSetup = {
  player: SOLO_PLAYER,
  slot: 0,
  team: 1,
  color: 'blue',
  controller: { kind: 'human' },
};

/** The single-player game: you alone on the prototype map. */
const SOLO: MatchConfig = {
  ...PROTOTYPE,
  setup: { seed: DEFAULT_SEED, seats: [localSeat] },
  local: SOLO_PLAYER,
};

/** The colors a comma list names, if it names a different one for each of `count` seats. */
function colorsOf(list: string | null, count: number) {
  const named = (list?.split(',') ?? []).slice(0, count);
  const valid =
    named.length === count &&
    new Set(named).size === count &&
    named.every((id) => (PLAYER_COLOR_IDS as readonly string[]).includes(id));
  return valid ? (named as PlayerColorId[]) : PLAYER_COLOR_IDS.slice(0, count);
}

/** The `index`-th of a comma list, the last one when the list is shorter. */
const pick = (list: string | null, index: number) => {
  const values = list?.split(',') ?? [];
  return values[Math.min(index, values.length - 1)] ?? '';
};

/**
 * The match an address asks for:
 * `?map=skirmish&teams=1,2,2,1&colors=blue,red,green,yellow&difficulty=hard,normal&personality=defensive&seed=7`,
 * or the single-player map (`?map=prototype`). `map` is a skirmish map's id
 * (`SKIRMISH_MAPS`: `skirmish` is Four Corners, `shrine-isles` Shrine Isles). `teams` has one entry per seat (2–4;
 * default `1,2`): the first is you, the rest are computer players. `factions` lists each
 * seat's faction (`human`, `orc`; default: all Human). `difficulty` and
 * `personality` list them in order; a shorter list repeats its last value. Anything
 * unreadable falls back to the default. `bench` (the frame-time benchmark) hands your seat to
 * a Normal Balanced computer player too, so every seat plays; the view stays yours.
 *
 * Development only: `humans=2` seats two humans (`p1`, `p2`), the shape of a network match,
 * and `you=2` plays the second one (the other just stands still).
 */
export function matchFromQuery(query: string): MatchConfig {
  const params = new URLSearchParams(query);
  const skirmish = skirmishMapById(params.get('map') ?? '');
  if (!skirmish) return SOLO;
  const asked = (params.get('teams') ?? '').split(',').map((t) => Number.parseInt(t, 10));
  const valid =
    asked.length >= 2 &&
    asked.length <= Math.min(MAX_PLAYERS, startSlotsOf(skirmish.map).length) &&
    asked.every((t) => t >= 1 && t <= 4);
  const teams = valid ? asked : [1, 2];
  const seed = Number.parseInt(params.get('seed') ?? '', 10);
  const colors = colorsOf(params.get('colors'), teams.length);
  const benchAi = { kind: 'ai', difficulty: 'normal', personality: 'balanced' } as const;
  const factions = (params.get('factions') ?? '').split(',');
  /** The seat's faction when the address names a known one; absent: the default (Human). */
  const factionOf = (i: number): Pick<SeatSetup, 'faction'> => {
    const asked = factions[i];
    return isFactionId(asked) ? { faction: asked } : {};
  };
  // Several humans: a test of what a network match looks like (development builds).
  const asHumans = import.meta.env.DEV ? Number.parseInt(params.get('humans') ?? '', 10) : 1;
  const humans = asHumans >= 2 ? Math.min(asHumans, teams.length) : 1;
  const you = Number.parseInt(params.get('you') ?? '', 10);
  const mine = humans > 1 && you >= 1 && you <= humans ? you - 1 : 0;
  const local = humans > 1 ? humanPlayerId(mine) : SOLO_PLAYER;
  const seats = teams.map((team, i): SeatSetup => {
    const color = colors[i] ?? 'blue';
    if (i < humans) {
      const player = humans > 1 ? humanPlayerId(i) : SOLO_PLAYER;
      const seat = { ...localSeat, player, slot: i, team, color, ...factionOf(i) };
      return params.has('bench') && i === 0 ? { ...seat, controller: benchAi } : seat;
    }
    const difficulty = pick(params.get('difficulty'), i - 1);
    const personality = pick(params.get('personality'), i - 1);
    return {
      player: aiPlayerId(i),
      slot: i,
      team,
      color,
      ...factionOf(i),
      controller: {
        kind: 'ai',
        difficulty: isAiDifficultyId(difficulty) ? (difficulty as AiDifficultyId) : 'normal',
        personality: isAiPersonalityId(personality) ? (personality as AiPersonalityId) : 'balanced',
      },
    };
  });
  return {
    map: skirmish.map,
    settlement: skirmish.settlement,
    setup: { seed: Number.isNaN(seed) ? DEFAULT_SEED : seed, seats },
    local,
  };
}
