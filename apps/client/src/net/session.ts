/**
 * This page's network match: the connection, the lobby as the server describes it, and
 * the ticks it sends. The lobby screen reads the store; the game store plays through
 * `netGame`. One per page: leaving a match loads the page again.
 */
import type { Client, Room } from '@colyseus/sdk';
import type { PlayerId } from '@roe/shared';
import {
  createTickQueue,
  HASH_EVERY,
  hashState,
  PROGRESS_EVERY,
  RECONNECT_SECONDS,
  ROOM_NAME,
  type Command,
  type EndReason,
  type GameState,
  type Hold,
  type LobbyAction,
  type LobbyState,
  type ServerMessages,
  type TickMessage,
} from '@roe/sim';
import { create } from 'zustand';
import { SERVER_URL, VERSIONS } from './config';

/** A free host sleeps when unused and takes about a minute to wake. */
const WAKE_MS = 100_000;

interface NetState {
  phase: 'idle' | 'connecting' | 'lobby' | 'playing';
  /** The server is slow to answer: it is probably waking up. */
  waking: boolean;
  /** The room's code, which a friend types to join. */
  code: string;
  /** This player's start slot in the lobby. */
  you: number;
  lobby: LobbyState | null;
  /** Why the last request failed. */
  problem: string | null;
  /** The two builds differ: the page offers to update itself. */
  outdated: boolean;
  /** The match to build, once the host has started it. */
  start: ServerMessages['start'] | null;
  /** Ticks have begun. */
  going: boolean;
  /** Why the server is waiting, and since when (for a countdown). */
  hold: (Hold & { since: number }) | null;
  /** False while this page is reconnecting. */
  connected: boolean;
  /** `lost`: the server itself is gone. */
  ended: { reason: EndReason | 'lost'; player?: PlayerId } | null;
  /** The last player who left the running match for good, and when. */
  gone: { player: PlayerId; since: number } | null;
  desync: number | null;
}

export const useNetStore = create<NetState>()(() => ({
  phase: 'idle',
  waking: false,
  code: '',
  you: 0,
  lobby: null,
  problem: null,
  outdated: false,
  start: null,
  going: false,
  hold: null,
  connected: true,
  ended: null,
  gone: null,
  desync: null,
}));

let room: Room | null = null;
const ticks = createTickQueue();
const listeners = new Set<() => void>();

const send = (type: string, message: unknown) => room?.send(type, message);

const PROBLEMS: Readonly<Record<string, string>> = {
  version:
    'You and your friend have different versions of the game. Both of you: update, then the host makes a new game.',
  full: 'That game has no free seat.',
  started: 'That game has already started.',
  origin: 'The server doesn’t accept this web address.',
};

function problemOf(error: unknown): string {
  if (error instanceof Unreachable && SERVER_URL && isLocal(SERVER_URL)) return error.message;
  const text = error instanceof Error ? error.message : String(error);
  const known = Object.keys(PROBLEMS).find((key) => text.includes(key));
  if (known) return PROBLEMS[known] as string;
  if (/not found|locked|invalid room/i.test(text)) return 'No open game has that code.';
  return 'The server can’t be reached. Check your connection and try again.';
}

/** A server on this machine doesn't sleep: it answers at once, or it isn't running. */
const isLocal = (url: string) =>
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
const LOCAL_MS = 3000;

class Unreachable extends Error {}

/** Waits until the server answers its health check. */
async function wake(url: string) {
  const local = isLocal(url);
  const health = `${url.replace(/^ws/, 'http').replace(/\/$/, '')}/health`;
  const slow = local ? undefined : setTimeout(() => useNetStore.setState({ waking: true }), 2500);
  const end = Date.now() + (local ? LOCAL_MS : WAKE_MS);
  try {
    for (;;) {
      try {
        const answer = await fetch(health, { signal: AbortSignal.timeout(10_000) });
        if (answer.ok) return;
      } catch {
        // Asleep or offline: ask again.
      }
      if (Date.now() > end) throw new Unreachable(`Server not reachable at ${url}`);
      await new Promise((resolve) => setTimeout(resolve, local ? 500 : 2000));
    }
  } finally {
    clearTimeout(slow);
    useNetStore.setState({ waking: false });
  }
}

function listen(joined: Room) {
  const on = <T extends keyof ServerMessages>(
    type: T,
    handle: (message: ServerMessages[T]) => void,
  ) => joined.onMessage(type, handle);

  on('lobby', ({ lobby, you }) =>
    useNetStore.setState({ phase: 'lobby', lobby, you, problem: null }),
  );
  on('refused', ({ why }) => useNetStore.setState({ problem: why }));
  on('start', (start) => {
    window.addEventListener('beforeunload', warnBeforeLeaving);
    useNetStore.setState({ phase: 'playing', start });
  });
  on('go', () => useNetStore.setState({ going: true }));
  on('tick', (tick) => {
    if (!ticks.push(tick)) send('since', { tick: ticks.received });
    else for (const listener of listeners) listener();
  });
  on('hold', ({ hold }) => useNetStore.setState({ hold: hold && { ...hold, since: Date.now() } }));
  on('desync', ({ tick }) => useNetStore.setState({ desync: tick }));
  on('gone', ({ player }) => useNetStore.setState({ gone: { player, since: Date.now() } }));
  on('ended', (ended) => useNetStore.setState({ ended }));

  // Keep trying for as long as the server holds the seat.
  joined.reconnection.minUptime = 0;
  joined.reconnection.maxDelay = 4000;
  joined.reconnection.maxRetries = Math.ceil(RECONNECT_SECONDS / 4) + 5;
  joined.onDrop(() => useNetStore.setState({ connected: false }));
  joined.onReconnect(() => {
    useNetStore.setState({ connected: true });
    send('since', { tick: ticks.received });
  });
  joined.onLeave(() => {
    const { phase, ended } = useNetStore.getState();
    if (phase === 'playing' && !ended) useNetStore.setState({ ended: { reason: 'lost' } });
    else if (phase === 'lobby') {
      room = null;
      const problem = 'The connection to the server was lost.';
      useNetStore.setState({ phase: 'idle', lobby: null, code: '', problem });
    }
  });
}

async function connect(enter: (client: Client) => Promise<Room>) {
  if (!SERVER_URL || useNetStore.getState().phase !== 'idle') return;
  useNetStore.setState({ phase: 'connecting', problem: null, outdated: false });
  try {
    await wake(SERVER_URL);
    // Loaded only for network play.
    const { Client } = await import('@colyseus/sdk');
    const joined = await enter(new Client(SERVER_URL));
    room = joined;
    listen(joined);
    useNetStore.setState({ code: joined.roomId });
  } catch (error) {
    console.error(error);
    const problem = problemOf(error);
    useNetStore.setState({ phase: 'idle', problem, outdated: problem === PROBLEMS.version });
  }
}

export const hostGame = () => connect((client) => client.create(ROOM_NAME, { versions: VERSIONS }));

export const joinGame = (code: string) =>
  connect((client) => client.joinById(code.trim().toUpperCase(), { versions: VERSIONS }));

export const sendLobby = (action: LobbyAction) => send('lobby', action);

export function leaveGame() {
  const left = room;
  room = null;
  void left?.leave();
  useNetStore.setState({ phase: 'idle', lobby: null, code: '', problem: null });
}

/** A match is running and leaving the page would give it up. */
const underWay = () => {
  const { phase, ended } = useNetStore.getState();
  return phase === 'playing' && !ended;
};

/** Closing or reloading the page in a match asks first. */
const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
  if (underWay()) event.preventDefault();
};

/** Leaves the match on purpose (the server counts it as a surrender), then `then`. */
export async function quitMatch(then: () => void) {
  const left = room;
  room = null;
  useNetStore.setState({ phase: 'idle' });
  // Don't hang on a server that is gone.
  await Promise.race([left?.leave(), new Promise((resolve) => setTimeout(resolve, 1000))]);
  then();
}

/** The last few states that were hashed, for the report of a desync. */
const checked = new Map<number, GameState>();

/** What is needed to find the cause of a desync, as a file's text. */
export function desyncReport(): string {
  const { desync, start, you } = useNetStore.getState();
  const state = desync === null ? undefined : checked.get(desync);
  return JSON.stringify({
    build: VERSIONS.build,
    browser: navigator.userAgent,
    seat: you,
    tick: desync,
    hash: state && hashState(state),
    start,
    state: state ?? null,
  });
}

/** What the running game needs of the connection. */
export const netGame = {
  /** Tells the server this page has built the match. */
  loaded: (fingerprint: string) => send('loaded', { fingerprint }),
  command: (command: Command) => send('command', command),
  /** The next tick to run, or null while the server hasn't sent it. */
  take: (): TickMessage | null => ticks.take(),
  /** Ticks received and not yet run. */
  get waiting() {
    return ticks.size;
  },
  /** Calls `listener` whenever a tick arrives. */
  onTick(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  /** After tick `tick`: lets the server see this page keeping up, and compare the games. */
  ran(tick: number, state: GameState) {
    if (tick % HASH_EVERY === 0) {
      send('progress', { tick, hash: hashState(state) });
      checked.set(tick, state);
      checked.delete(tick - HASH_EVERY * 4);
    } else if (tick % PROGRESS_EVERY === 0) send('progress', { tick });
  },
  setPaused: (paused: boolean) => send('pause', { paused }),
};
