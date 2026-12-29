/**
 * The lockstep protocol between a match room and its clients. The server never simulates:
 * it seats the players, then hands everyone the same list of commands for every tick.
 */
import type { PlayerId } from '@roe/shared';
import type { MatchSetup } from '../match/setup.js';
import type { IssuedCommand } from '../commands/types.js';
import type { LobbyState } from './lobby.js';

/** Raised with every change to these messages: both sides must speak the same. */
export const NET_PROTOCOL = 4;
export const ROOM_NAME = 'match';

/** Ticks between a client's state hashes (5 s). */
export const HASH_EVERY = 50;
/** Ticks between a client's progress reports. */
export const PROGRESS_EVERY = 10;
/** The server waits while a client is further behind than this (5 s). */
export const MAX_LAG_TICKS = 50;
/** How long a dropped player's seat is held. */
export const RECONNECT_SECONDS = 120;

/** How long the others have to vote once somebody wants a rematch, and to come back to it. */
export const REMATCH_SECONDS = 60;

/** What must be equal for two machines to compute the same match. */
export interface Versions {
  protocol: number;
  /** The client build (its commit). */
  build: string;
  /** `SAVE_VERSION`: the shape of the state. */
  save: number;
}

/** One tick: the commands to apply, in this order. */
export interface TickMessage {
  n: number;
  commands: readonly IssuedCommand[];
}

/** Why no ticks are coming. */
export type Hold =
  | { kind: 'paused'; by: PlayerId }
  /** Somebody can't keep up. */
  | { kind: 'behind'; player: PlayerId }
  /** Somebody's connection broke; their seat is held until `until` (ms since 1970). */
  | { kind: 'dropped'; player: PlayerId; seconds: number }
  /** Somebody's page was loaded again and is running the match from the start. */
  | { kind: 'rejoining'; player: PlayerId };

export type EndReason =
  /** A player left before the first tick: there is no match to go on with. */
  | 'left'
  /** The machines computed different games. */
  | 'desync'
  /** The two browsers built different worlds. */
  | 'mismatch';

/** A running match from its first tick: what a page that lost it needs to get back. */
export interface Replay {
  setup: MatchSetup;
  mapId: string;
  you: PlayerId;
  /** The last tick so far; no more are handed out until this player has run it. */
  upTo: number;
  /** The ticks up to `upTo` that carried commands; all others were empty. */
  commands: readonly TickMessage[];
  hold: Hold | null;
}

/** Server to client, by message type. */
export interface ServerMessages {
  lobby: { lobby: LobbyState; you: number };
  start: { setup: MatchSetup; mapId: string; you: PlayerId };
  /** Everybody has built the same world: ticks begin. */
  go: Record<string, never>;
  tick: TickMessage;
  hold: { hold: Hold | null };
  desync: { tick: number };
  /** A player left a running match for good and has surrendered; the others play on. */
  gone: { player: PlayerId };
  ended: { reason: EndReason; player?: PlayerId };
  replay: Replay;
  /** Who wants a rematch of the decided match, and how long the others have. */
  rematch: { votes: readonly PlayerId[]; seconds: number };
  /** This player didn't vote in time: their seat is gone. */
  missed: Record<string, never>;
  /** Everybody voted: the room is a lobby again. Load the page anew and `rejoin`. */
  again: Record<string, never>;
  /** The lobby or a rejoin refused something; nothing changed. */
  refused: { why: string };
}

/** Client to server, by message type. `lobby` and `command` are parsed, never trusted. */
export interface ClientMessages {
  lobby: unknown;
  loaded: { fingerprint: string };
  command: unknown;
  progress: { tick: number; hash?: string };
  pause: { paused: boolean };
  /** After a short drop: send again every tick after this one. */
  since: { tick: number };
  /** The state says every player has won or lost; `result` must be equal for everyone. */
  decided: { result: string };
  /** A vote for a rematch of the decided match. */
  rematch: Record<string, never>;
  /** After a reload (`reconnect` with the seat's token): send the `replay`, or the lobby. */
  rejoin: { versions: Versions };
}
