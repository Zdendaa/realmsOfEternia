import type { PlayerId } from '@roe/shared';
import { skirmishMapById } from '@roe/game-data';
import { decodeSave, type MatchSetup, type MatchContent, type SavedGame } from '@roe/sim';
import { useNetStore } from '../net/session';
import { CONTENTS } from './matchContents';
import { matchFromQuery, SOLO_PLAYER, type MatchConfig } from './matchFromQuery';
import { takeResume } from './resume';
import { SaveError } from './saveError';
import { saveSlots } from './saveSlots';

export { aiPlayerId, SOLO_PLAYER, type MatchConfig } from './matchFromQuery';

/** Who a saved match is played as: the solo human, or the first human of several. */
const localOf = (setup: MatchSetup): PlayerId =>
  setup.seats.some((s) => s.player === SOLO_PLAYER)
    ? SOLO_PLAYER
    : (setup.seats.find((s) => s.controller.kind === 'human')?.player ?? SOLO_PLAYER);

const loadedMatch = (content: MatchContent, setup: MatchSetup): MatchConfig => ({
  ...content,
  setup,
  local: localOf(setup),
});

interface Start {
  match: MatchConfig;
  /** The saved game it goes on from; null: a new match. */
  save: SavedGame | null;
  /** The automatic save a refreshed page goes on from. */
  resumed: string | null;
}

/** The match the lobby's host started. */
function networkStart(): Start | null {
  const start = useNetStore.getState().start;
  if (!start) return null;
  const entry = skirmishMapById(start.mapId);
  if (!entry) throw new Error(`Unknown map "${start.mapId}"`);
  const { map, settlement } = entry;
  const match = { map, settlement, setup: start.setup, local: start.you };
  return { match, save: null, resumed: null };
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
    return { match: loadedMatch(content, save.setup), save, resumed };
  }
  const { search } = window.location;
  const id = new URLSearchParams(search).get('load');
  if (id === null) return { match: matchFromQuery(search), save: null, resumed: null };
  const loaded = decodeSave(saveSlots.read(id) ?? '', CONTENTS);
  if (!loaded.ok) throw new SaveError(loaded.issue);
  const { save, content } = loaded;
  return { match: loadedMatch(content, save.setup), save, resumed: null };
}

const network = networkStart();
const START = network ?? findStart();

/** A match with a friend, over the server. */
export const NETWORKED = network !== null;

/** This page's match. */
export const MATCH: MatchConfig = START.match;
export const SAVED: SavedGame | null = START.save;
export const RESUMED: string | null = START.resumed;

/** The player this page plays. */
export const LOCAL_PLAYER: PlayerId = MATCH.local;
/**
 * Every player whose fog of war the simulation keeps: all humans, because commands are
 * judged by what their issuer sees and every machine must judge them alike.
 */
export const VIEWERS: readonly PlayerId[] = [
  ...new Set([
    ...MATCH.setup.seats.filter((s) => s.controller.kind === 'human').map((s) => s.player),
    // The benchmark hands your seat to a computer player; you still look through it.
    LOCAL_PLAYER,
  ]),
];

export const seatOf = (player: PlayerId) => MATCH.setup.seats.find((s) => s.player === player);
