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
import {
  decodeSave,
  type MatchContent,
  type MatchSetup,
  type SavedGame,
  type SeatSetup,
} from '@roe/sim';
import { CONTENTS, PROTOTYPE } from './matchContents';
import { takeResume } from './resume';
import { SaveError } from './saveError';
import { saveSlots } from './saveSlots';

/**
 * The local player's id. In multiplayer the server attaches the real player from the
 * network session; commands themselves never carry it.
 */
export const LOCAL_PLAYER: PlayerId = 'local';

/** The computer player in seat `index` (1-based among the others). */
export const aiPlayerId = (index: number): PlayerId => `ai-${index}`;

export interface MatchConfig extends MatchContent {
  setup: MatchSetup;
}

const DEFAULT_SEED = 1;

const localSeat: SeatSetup = {
  player: LOCAL_PLAYER,
  slot: 0,
  team: 1,
  color: 'blue',
  controller: { kind: 'human' },
};

/** The single-player game: you alone on the prototype map. */
const SOLO: MatchConfig = {
  ...PROTOTYPE,
  setup: { seed: DEFAULT_SEED, seats: [localSeat] },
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
  const seats = teams.map((team, i): SeatSetup => {
    const color = colors[i] ?? 'blue';
    if (i === 0) {
      const seat = { ...localSeat, team, color, ...factionOf(i) };
      return params.has('bench') ? { ...seat, controller: benchAi } : seat;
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
  };
}

interface Start {
  match: MatchConfig;
  /** The saved game it goes on from; null: a new match. */
  save: SavedGame | null;
  /** The automatic save a refreshed page goes on from. */
  resumed: string | null;
}

/**
 * What this page plays: after a refresh, the match it was playing; else what the address
 * says, a save (`?load=`) or a new match.
 */
function findStart(): Start {
  const resumed = takeResume();
  const resume = resumed && decodeSave(saveSlots.read(resumed) ?? '', CONTENTS);
  if (resume && resume.ok) {
    const { save, content } = resume;
    return { match: { ...content, setup: save.setup }, save, resumed };
  }
  const { search } = window.location;
  const id = new URLSearchParams(search).get('load');
  if (id === null) return { match: matchFromQuery(search), save: null, resumed: null };
  const loaded = decodeSave(saveSlots.read(id) ?? '', CONTENTS);
  if (!loaded.ok) throw new SaveError(loaded.issue);
  const { save, content } = loaded;
  return { match: { ...content, setup: save.setup }, save, resumed: null };
}

const START = findStart();

/** This page's match. */
export const MATCH: MatchConfig = START.match;
export const SAVED: SavedGame | null = START.save;
export const RESUMED: string | null = START.resumed;

export const seatOf = (player: PlayerId) => MATCH.setup.seats.find((s) => s.player === player);
