/**
 * The lobby of a network match as plain data and pure rules: the server applies what
 * clients ask for, clients show the result.
 */
import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  isAiDifficultyId,
  isAiPersonalityId,
  isFactionId,
  PLAYER_COLOR_IDS,
  skirmishMapById,
  SKIRMISH_MAPS,
  type AiDifficultyId,
  type AiPersonalityId,
  type FactionId,
  type PlayerColorId,
} from '@roe/game-data';
import { startSlotsOf, type PlayerId } from '@roe/shared';
import { hasNeutralRaids } from '../mission/mission.js';
import { matchSetupIssue, type MatchSetup, type SeatSetup } from '../match/setup.js';

interface Taken {
  faction: FactionId;
  color: PlayerColorId;
  team: number;
}

export type LobbySlot =
  /** Nobody plays this start. */
  | { kind: 'closed' }
  /** Waits for a person. */
  | { kind: 'open' }
  | (Taken & { kind: 'ai'; difficulty: AiDifficultyId; personality: AiPersonalityId })
  /** `name`: the person's nickname, '' for none. */
  | (Taken & { kind: 'human'; ready: boolean; name: string });

export interface LobbyState {
  mapId: string;
  seed: number;
  /** One per start slot of the map. */
  slots: readonly LobbySlot[];
  /** The host's choice of `MatchSetup.neutralRaids`; absent: off. */
  neutralRaids?: boolean;
  /** The slot of the player who runs the lobby. */
  host: number;
  /** Listed for anyone to join; absent: only with the code. */
  public?: boolean;
}

export type LobbyAction =
  | { type: 'map'; mapId: string }
  | { type: 'seed'; seed: number }
  | { type: 'raids'; on: boolean }
  | { type: 'public'; on: boolean }
  /** The host sends the person in `slot` away. */
  | { type: 'kick'; slot: number }
  | {
      type: 'slot';
      slot: number;
      kind: 'closed' | 'open' | 'ai';
      difficulty?: AiDifficultyId;
      personality?: AiPersonalityId;
      faction?: FactionId;
    }
  | { type: 'team'; slot: number; team: number }
  /** A person's own seat. */
  | { type: 'me'; faction?: FactionId; color?: PlayerColorId; ready?: boolean }
  | { type: 'start' };

export const humanPlayerId = (slot: number): PlayerId => `p${slot + 1}`;
const aiId = (slot: number): PlayerId => `ai-${slot}`;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isSlot = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 8;

/** A message from a client as a lobby action, or null. */
export function parseLobbyAction(input: unknown): LobbyAction | null {
  if (!isObject(input)) return null;
  switch (input.type) {
    case 'map':
      return typeof input.mapId === 'string' ? { type: 'map', mapId: input.mapId } : null;
    case 'seed':
      return typeof input.seed === 'number' && Number.isSafeInteger(input.seed)
        ? { type: 'seed', seed: input.seed }
        : null;
    case 'raids':
      return typeof input.on === 'boolean' ? { type: 'raids', on: input.on } : null;
    case 'public':
      return typeof input.on === 'boolean' ? { type: 'public', on: input.on } : null;
    case 'kick':
      return isSlot(input.slot) ? { type: 'kick', slot: input.slot } : null;
    case 'slot': {
      const { slot, kind, difficulty, personality, faction } = input;
      if (!isSlot(slot) || (kind !== 'closed' && kind !== 'open' && kind !== 'ai')) return null;
      return {
        type: 'slot',
        slot,
        kind,
        ...(typeof difficulty === 'string' && isAiDifficultyId(difficulty) && { difficulty }),
        ...(typeof personality === 'string' && isAiPersonalityId(personality) && { personality }),
        ...(typeof faction === 'string' && isFactionId(faction) && { faction }),
      } as LobbyAction;
    }
    case 'team': {
      const { slot, team } = input;
      return isSlot(slot) && typeof team === 'number' && [1, 2, 3, 4].includes(team)
        ? { type: 'team', slot, team }
        : null;
    }
    case 'me': {
      const { faction, color, ready } = input;
      return {
        type: 'me',
        ...(typeof faction === 'string' && isFactionId(faction) && { faction }),
        ...((PLAYER_COLOR_IDS as readonly unknown[]).includes(color) && { color }),
        ...(typeof ready === 'boolean' && { ready }),
      } as LobbyAction;
    }
    case 'start':
      return { type: 'start' };
    default:
      return null;
  }
}

/** The first color nobody in `slots` holds. */
function freeColor(slots: readonly LobbySlot[]): PlayerColorId {
  const taken = new Set(slots.map((s) => ('color' in s ? s.color : null)));
  return PLAYER_COLOR_IDS.find((color) => !taken.has(color)) ?? 'blue';
}

const taken = (slots: readonly LobbySlot[], index: number): Taken => ({
  faction: 'human',
  color: freeColor(slots),
  team: index + 1,
});

const replace = (slots: readonly LobbySlot[], index: number, slot: LobbySlot) =>
  slots.map((s, i) => (i === index ? slot : s));

/** The longest nickname, in characters. */
export const MAX_NAME_LENGTH = 16;

/**
 * A nickname as it may be shown: without control and invisible characters, single spaces,
 * at most `MAX_NAME_LENGTH` characters. '' when nothing is left (or it is no string).
 */
export function cleanName(input: unknown): string {
  if (typeof input !== 'string') return '';
  const visible = input.replace(/\s+/g, ' ').replace(/\p{C}/gu, '');
  return [...visible.trim()].slice(0, MAX_NAME_LENGTH).join('').trim();
}

/** A new lobby: its host in the first start, a second seat waiting for another person. */
export function createLobby(
  seed: number,
  mapId = SKIRMISH_MAPS[0]?.map.id ?? '',
  name = '',
): LobbyState {
  const entry = skirmishMapById(mapId) ?? SKIRMISH_MAPS[0];
  if (!entry) throw new Error('no skirmish map');
  let slots: LobbySlot[] = startSlotsOf(entry.map).map((_, i) =>
    i === 1 ? { kind: 'open' } : { kind: 'closed' },
  );
  const host: LobbySlot = { kind: 'human', ready: false, name, ...taken(slots, 0) };
  slots = replace(slots, 0, host) as LobbySlot[];
  return { mapId: entry.map.id, seed, slots, host: 0 };
}

/** Seats a new person in the first open start. Null when there is none. */
export function joinLobby(
  lobby: LobbyState,
  name = '',
): { lobby: LobbyState; slot: number } | null {
  const slot = lobby.slots.findIndex((s) => s.kind === 'open');
  if (slot < 0) return null;
  const seat: LobbySlot = { kind: 'human', ready: false, name, ...taken(lobby.slots, slot) };
  return { lobby: { ...lobby, slots: replace(lobby.slots, slot, seat) }, slot };
}

/** Frees a person's start before the match; the host's role passes on. */
export function leaveLobby(lobby: LobbyState, slot: number): LobbyState {
  const slots = replace(lobby.slots, slot, { kind: 'open' });
  const next = slots.findIndex((s) => s.kind === 'human');
  return { ...lobby, slots, host: lobby.host === slot && next >= 0 ? next : lobby.host };
}

/**
 * The lobby a finished match goes back to: the same map, seats, teams and settings with a
 * new seed, nobody ready yet, and the starts of the people who are gone open again.
 */
export function rematchLobby(
  lobby: LobbyState,
  present: ReadonlySet<number>,
  seed: number,
): LobbyState {
  const left = lobby.slots.flatMap((s, i) => (s.kind === 'human' && !present.has(i) ? [i] : []));
  const without = left.reduce(leaveLobby, lobby);
  const slots = without.slots.map((s) => (s.kind === 'human' ? { ...s, ready: false } : s));
  return { ...without, slots, seed };
}

/** The person in `slot` is back for the rematch they voted for. */
export function readyUp(lobby: LobbyState, slot: number): LobbyState {
  const seat = lobby.slots[slot];
  if (seat?.kind !== 'human') return lobby;
  return { ...lobby, slots: replace(lobby.slots, slot, { ...seat, ready: true }) };
}

type Applied = { ok: true; lobby: LobbyState } | { ok: false; why: string };
const refuse = (why: string): Applied => ({ ok: false, why });
const done = (lobby: LobbyState): Applied => ({ ok: true, lobby });

/** What the person in slot `by` asks for (`start` is checked by `lobbySetup`). */
export function applyLobbyAction(lobby: LobbyState, by: number, action: LobbyAction): Applied {
  const mine = lobby.slots[by];
  if (mine?.kind !== 'human') return refuse('You have no seat.');
  if (action.type === 'me') {
    const color = action.color ?? mine.color;
    // Asking for a taken color swaps the two.
    const slots = lobby.slots.map((s, i): LobbySlot => {
      if (i === by) {
        const faction = action.faction ?? mine.faction;
        // Changing anything else takes "ready" back.
        const changed = faction !== mine.faction || color !== mine.color;
        return { ...mine, faction, color, ready: action.ready ?? (!changed && mine.ready) };
      }
      return 'color' in s && s.color === color ? { ...s, color: mine.color } : s;
    });
    return done({ ...lobby, slots });
  }
  if (by !== lobby.host) return refuse('Only the host changes that.');
  if (action.type === 'start') return done(lobby);
  if (action.type === 'seed') return done({ ...lobby, seed: action.seed });
  if (action.type === 'public') return done({ ...lobby, public: action.on });
  if (action.type === 'kick') {
    if (action.slot === by || lobby.slots[action.slot]?.kind !== 'human') {
      return refuse('Nobody there to send away.');
    }
    return done(leaveLobby(lobby, action.slot));
  }
  /** A change of the match itself: everyone looks again. */
  const unready = (slots: readonly LobbySlot[]) =>
    slots.map((s) => (s.kind === 'human' ? { ...s, ready: false } : s));
  if (action.type === 'raids') {
    return done({ ...lobby, neutralRaids: action.on, slots: unready(lobby.slots) });
  }
  if (action.type === 'map') {
    const entry = skirmishMapById(action.mapId);
    if (!entry) return refuse('Unknown map.');
    const count = startSlotsOf(entry.map).length;
    if (lobby.slots.slice(count).some((s) => s.kind === 'human')) {
      return refuse('This map has too few starts for the people here.');
    }
    const slots = Array.from(
      { length: count },
      (_, i): LobbySlot => lobby.slots[i] ?? { kind: 'closed' },
    );
    return done({ ...lobby, mapId: entry.map.id, slots: unready(slots) });
  }
  const slot = lobby.slots[action.slot];
  if (!slot) return refuse('The map has no such start.');
  if (action.type === 'team') {
    if (!('team' in slot)) return refuse('Nobody plays that start.');
    const slots = replace(lobby.slots, action.slot, { ...slot, team: action.team });
    return done({ ...lobby, slots: unready(slots) });
  }
  if (slot.kind === 'human') return refuse('A person sits there.');
  let next: LobbySlot = { kind: action.kind === 'open' ? 'open' : 'closed' };
  if (action.kind === 'ai') {
    const before = slot.kind === 'ai' ? slot : undefined;
    next = {
      kind: 'ai',
      ...(before ?? taken(lobby.slots, action.slot)),
      difficulty: action.difficulty ?? before?.difficulty ?? 'normal',
      personality: action.personality ?? before?.personality ?? 'balanced',
      ...(action.faction && { faction: action.faction }),
    };
  }
  return done({ ...lobby, slots: unready(replace(lobby.slots, action.slot, next)) });
}

/** The match the lobby describes, or why it can't start yet. */
export function lobbySetup(
  lobby: LobbyState,
): { ok: true; setup: MatchSetup } | { ok: false; why: string } {
  const entry = skirmishMapById(lobby.mapId);
  if (!entry) return { ok: false, why: 'Unknown map.' };
  if (lobby.slots.some((s) => s.kind === 'open')) {
    return { ok: false, why: 'A seat is still open: wait for someone or close it.' };
  }
  if (lobby.slots.some((s, i) => s.kind === 'human' && i !== lobby.host && !s.ready)) {
    return { ok: false, why: 'Not everyone is ready.' };
  }
  const seats = lobby.slots.flatMap((s, slot): SeatSetup[] => {
    if (s.kind !== 'human' && s.kind !== 'ai') return [];
    const { faction, color, team } = s;
    return [
      s.kind === 'human'
        ? { player: humanPlayerId(slot), slot, team, color, faction, controller: { kind: 'human' } }
        : {
            player: aiId(slot),
            slot,
            team,
            color,
            faction,
            controller: { kind: 'ai', difficulty: s.difficulty, personality: s.personality },
          },
    ];
  });
  if (new Set(seats.map((s) => s.team)).size < 2) {
    return { ok: false, why: 'A match needs two sides.' };
  }
  // A choice made on another map is not carried into one without raids.
  const raids = lobby.neutralRaids === true && hasNeutralRaids(entry.map);
  const setup = { seed: lobby.seed, seats, ...(raids && { neutralRaids: true }) };
  const issue = matchSetupIssue(entry.map, setup);
  return issue ? { ok: false, why: issue } : { ok: true, setup };
}

export const AI_CHOICES = {
  difficulties: Object.keys(AI_DIFFICULTIES) as AiDifficultyId[],
  personalities: Object.keys(AI_PERSONALITIES) as AiPersonalityId[],
};

/** The names of the people in the lobby, by the player id they play as. */
export const lobbyNames = (lobby: LobbyState): Record<PlayerId, string> =>
  Object.fromEntries(
    lobby.slots.flatMap((s, i) =>
      s.kind === 'human' && s.name ? [[humanPlayerId(i), s.name] as const] : [],
    ),
  );

/** One start of a listed game that somebody plays or can take. */
export type ListedSeat =
  | { kind: 'open' }
  | { kind: 'human'; name: string; faction: FactionId; team: number }
  | { kind: 'ai'; faction: FactionId; team: number; difficulty: AiDifficultyId };

/** What the list of public games shows of a lobby. */
export interface LobbySummary {
  mapId: string;
  /** The host's name, '' for none. */
  host: string;
  seats: readonly ListedSeat[];
  raids: boolean;
}

export function lobbySummary(lobby: LobbyState): LobbySummary {
  const host = lobby.slots[lobby.host];
  const entry = skirmishMapById(lobby.mapId);
  return {
    mapId: lobby.mapId,
    host: host?.kind === 'human' ? host.name : '',
    seats: lobby.slots.flatMap((s): ListedSeat[] => {
      if (s.kind === 'closed') return [];
      if (s.kind === 'open') return [{ kind: 'open' }];
      const { faction, team } = s;
      return s.kind === 'human'
        ? [{ kind: 'human', name: s.name, faction, team }]
        : [{ kind: 'ai', faction, team, difficulty: s.difficulty }];
    }),
    raids: lobby.neutralRaids === true && !!entry && hasNeutralRaids(entry.map),
  };
}
