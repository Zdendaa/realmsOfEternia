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
  replayTicks,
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
import { httpUrl } from './games';
import { savedNickname } from './nickname';
import { holdSeat, rejoinSeats, seatKey, type RejoinEntry } from './rejoin';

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
  /** `slow`: the server gave this page's seat up because it didn't keep up. */
  ended: { reason: EndReason | 'lost' | 'slow'; player?: PlayerId } | null;
  /** In a public game: the pauses this player has left; null: no limit. */
  pausesLeft: number | null;
  /** The last player who left the running match for good, and when. */
  gone: { player: PlayerId; since: number } | null;
  desync: number | null;
  /** While a rejoined match is being run again from the start: how far it has got. */
  replay: { done: number; total: number } | null;
  /** A rejoin was refused: the server has given this page's seat away, or the match is over. */
  seatLost: boolean;
  /** A running rematch vote of the decided match: who asked, and the time left at `since`. */
  vote: { votes: readonly PlayerId[]; seconds: number; since: number } | null;
  /** The others went to a rematch without this player. */
  missed: boolean;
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
  pausesLeft: null,
  gone: null,
  desync: null,
  replay: null,
  seatLost: false,
  vote: null,
  missed: false,
}));

let room: Room | null = null;
const ticks = createTickQueue();
const listeners = new Set<() => void>();

const send = (type: string, message: unknown) => room?.send(type, message);

/** The ticks of a rejoined match not yet run (`netGame.replayTicks`). */
let replay: TickMessage[] = [];
/** `rejoin` was sent and the replay hasn't arrived: live ticks mean nothing yet. */
let awaitingReplay = false;

/** How often the page notes that it still holds its seat. */
const REMEMBER_MS = 2000;
/** The seat of the running match, while this page holds it. */
let seat: { key: string; player: string; release: () => void; timer: number } | null = null;

/** Notes the seat with the token as it is now (it changes with every reconnect). */
function remember() {
  if (!room || !seat) return;
  const { code } = useNetStore.getState();
  const { player } = seat;
  const token = room.reconnectionToken;
  rejoinSeats.save({ token, code, player, build: VERSIONS.build, at: Date.now() });
}

function hold(code: string, player: string) {
  if (seat) return;
  const key = seatKey({ code, player });
  const timer = window.setInterval(remember, REMEMBER_MS);
  seat = { key, player, release: holdSeat(key), timer };
  window.addEventListener('pagehide', remember);
  remember();
}

/** The room is a lobby again: loads the page anew, which takes the seat back. */
function returnToLobby(code: string) {
  if (!room || !seat) return;
  const { player } = seat;
  const token = room.reconnectionToken;
  rejoinSeats.noteReturn({ token, code, player, build: VERSIONS.build, at: Date.now() });
  window.removeEventListener('beforeunload', warnBeforeLeaving);
  window.location.assign(window.location.pathname);
}

/** Whether this page has told the server how the match ended. */
let reported = false;

/** Tells the server once that every player has won or lost: only then is a rematch held. */
function reportEnd(state: GameState) {
  const seats = useNetStore.getState().start?.setup.seats;
  if (reported || !seats?.every((s) => state.outcome[s.player])) return;
  reported = true;
  send('decided', { result: JSON.stringify(seats.map((s) => state.outcome[s.player])) });
}

/** There is nothing to come back to: the match is over for this page. */
function forget() {
  if (!seat) return;
  window.clearInterval(seat.timer);
  window.removeEventListener('pagehide', remember);
  rejoinSeats.clear(seat.key);
  seat.release();
  seat = null;
}

const PROBLEMS: Readonly<Record<string, string>> = {
  version:
    'You and the host have different versions of the game. Everyone: update, then the host makes a new game.',
  kicked: 'The host has removed you from that game.',
  busy: 'The server has no room for another game right now. Try again later.',
  limit: 'You have too many games open already. Close one first.',
  idle: 'The game was closed: nothing happened in its lobby for a long time.',
  full: 'That game has no free seat.',
  started: 'That game has already started.',
  origin: 'The server doesn’t accept this web address.',
  over: 'That match has gone on without you, or it is over.',
};

function problemOf(error: unknown): string {
  if (error instanceof Unreachable && SERVER_URL && isLocal(SERVER_URL)) return error.message;
  const text = error instanceof Error ? error.message : String(error);
  const known = Object.keys(PROBLEMS).find((key) => text.includes(key));
  if (known) return PROBLEMS[known] as string;
  if (/reconnection token|expired|already consumed|failed to reconnect/i.test(text)) {
    return PROBLEMS.over as string;
  }
  if (/not found|locked|invalid room/i.test(text)) {
    return awaitingReplay ? (PROBLEMS.over as string) : 'No open game has that code any more.';
  }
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
  const health = httpUrl('/health', url);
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
  /** The seat this page plays, known once the match starts. */
  let starting = '';

  const rejected = (why: string) => {
    // A rejoin the server won't take: nothing to wait for.
    awaitingReplay = false;
    room = null;
    void joined.leave();
    forget();
    const problem = PROBLEMS[why] ?? PROBLEMS.over;
    useNetStore.setState({ phase: 'idle', problem, seatLost: true });
  };

  on('lobby', ({ lobby, you }) => {
    if (awaitingReplay) {
      // Back for a rematch: a lobby holds no seat to come back to.
      awaitingReplay = false;
      forget();
    } else if (useNetStore.getState().phase === 'playing') return;
    useNetStore.setState({ phase: 'lobby', lobby, you, problem: null });
  });
  /** The server is about to close the connection on purpose: nothing to recover. */
  const shut = () => {
    joined.reconnection.enabled = false;
    awaitingReplay = false;
    room = null;
    forget();
  };
  const toMenu = (problem: string) =>
    useNetStore.setState({ phase: 'idle', lobby: null, code: '', problem });
  on('kicked', ({ why }) => {
    const playing = useNetStore.getState().phase === 'playing';
    shut();
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    if (why === 'slow' && playing) useNetStore.setState({ ended: { reason: 'slow' } });
    else toMenu(PROBLEMS.kicked as string);
  });
  on('closed', () => {
    shut();
    toMenu(PROBLEMS.idle as string);
  });
  on('pauses', ({ left }) => useNetStore.setState({ pausesLeft: left }));
  on('rematch', ({ votes, seconds }) =>
    useNetStore.setState({ vote: { votes, seconds, since: Date.now() } }),
  );
  on('missed', () => {
    shut();
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    useNetStore.setState({ missed: true, vote: null });
  });
  on('again', () => {
    // A page that has just loaded anew is where this leads already.
    if (useNetStore.getState().phase === 'playing') returnToLobby(joined.roomId);
  });
  on('refused', ({ why }) =>
    awaitingReplay ? rejected(why) : useNetStore.setState({ problem: why }),
  );
  on('start', (start) => {
    starting = start.you;
    window.addEventListener('beforeunload', warnBeforeLeaving);
    useNetStore.setState({ phase: 'playing', start });
  });
  on('go', () => {
    useNetStore.setState({ going: true });
    hold(joined.roomId, starting);
  });
  on('replay', ({ setup, mapId, you, names, upTo, commands, hold: held }) => {
    if (!awaitingReplay) return;
    awaitingReplay = false;
    replay = replayTicks(upTo, commands);
    ticks.resume(upTo);
    window.addEventListener('beforeunload', warnBeforeLeaving);
    useNetStore.setState({
      phase: 'playing',
      start: { setup, mapId, you, names },
      replay: { done: 0, total: upTo },
      going: true,
      hold: held && { ...held, since: Date.now() },
    });
    hold(joined.roomId, you);
  });
  on('tick', (tick) => {
    if (awaitingReplay) return;
    if (!ticks.push(tick)) send('since', { tick: ticks.received });
    else for (const listener of listeners) listener();
  });
  on('hold', ({ hold }) => useNetStore.setState({ hold: hold && { ...hold, since: Date.now() } }));
  on('desync', ({ tick }) => useNetStore.setState({ desync: tick }));
  on('gone', ({ player }) => useNetStore.setState({ gone: { player, since: Date.now() } }));
  on('ended', (ended) => {
    forget();
    useNetStore.setState({ ended });
  });

  // Keep trying for as long as the server holds the seat.
  joined.reconnection.minUptime = 0;
  joined.reconnection.maxDelay = 4000;
  joined.reconnection.maxRetries = Math.ceil(RECONNECT_SECONDS / 4) + 5;
  joined.onDrop(() => useNetStore.setState({ connected: false }));
  joined.onReconnect(() => {
    useNetStore.setState({ connected: true });
    if (awaitingReplay) send('rejoin', { versions: VERSIONS });
    else send('since', { tick: ticks.received });
    // The new token is in place only after this handler.
    setTimeout(remember, 0);
  });
  joined.onLeave(() => {
    const { phase, ended, missed } = useNetStore.getState();
    if (missed) return;
    if (awaitingReplay) rejected('over');
    else if (phase === 'playing' && !ended) useNetStore.setState({ ended: { reason: 'lost' } });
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

const joinOptions = () => ({ versions: VERSIONS, name: savedNickname() });

export const hostGame = () => connect((client) => client.create(ROOM_NAME, joinOptions()));

export const joinGame = (code: string) =>
  connect((client) => client.joinById(code.trim().toUpperCase(), joinOptions()));

/** Takes back the seat of a match this browser was in, after a reload or a closed tab. */
export async function rejoinGame(entry: RejoinEntry) {
  awaitingReplay = true;
  await connect((client) => client.reconnect(entry.token));
  if (room) {
    // At once: the token just used is spent, and this page may be reloaded again.
    hold(room.roomId, entry.player);
    return send('rejoin', { versions: VERSIONS });
  }
  awaitingReplay = false;
  // An unreachable server can be tried again; a seat it no longer knows can't.
  if (useNetStore.getState().problem === PROBLEMS.over) {
    rejoinSeats.clear(seatKey(entry));
    useNetStore.setState({ seatLost: true });
  }
}

/** On a page loaded for a rematch: goes back into the lobby. Call once, before drawing. */
export function resumeReturn() {
  const entry = rejoinSeats.takeReturn();
  if (entry && SERVER_URL) void rejoinGame(entry);
}

/** Gives a remembered seat up at once, so the others needn't wait for it. */
export async function abandonGame(entry: RejoinEntry) {
  rejoinSeats.clear(seatKey(entry));
  if (!SERVER_URL) return;
  try {
    const { Client } = await import('@colyseus/sdk');
    const joined = await new Client(SERVER_URL).reconnect(entry.token);
    await joined.leave();
  } catch (error) {
    // Already given up by the server, or it can't be reached: nothing more to do.
    console.warn(error);
  }
}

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
  forget();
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
  /** The ticks of a rejoined match, to be run before anything else. */
  replayTicks: (): readonly TickMessage[] => replay,
  /** After each replayed tick: only the checkpoints are compared. */
  replayed(tick: number, state: GameState) {
    if (tick % HASH_EVERY !== 0) return;
    send('progress', { tick, hash: hashState(state) });
    checked.set(tick, state);
    checked.delete(tick - HASH_EVERY * 4);
  },
  replayProgress(done: number) {
    const { replay: now } = useNetStore.getState();
    if (now) useNetStore.setState({ replay: { ...now, done } });
  },
  /** The replay has reached tick `tick`: the server goes on. */
  caughtUp(state: GameState) {
    replay = [];
    useNetStore.setState({ replay: null });
    send('progress', { tick: state.tick });
    reportEnd(state);
  },
  voteRematch: () => send('rematch', {}),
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
    reportEnd(state);
    if (tick % HASH_EVERY === 0) {
      send('progress', { tick, hash: hashState(state) });
      checked.set(tick, state);
      checked.delete(tick - HASH_EVERY * 4);
    } else if (tick % PROGRESS_EVERY === 0) send('progress', { tick });
  },
  setPaused: (paused: boolean) => send('pause', { paused }),
};
