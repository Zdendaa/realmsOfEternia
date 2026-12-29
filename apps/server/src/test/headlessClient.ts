/** Test-only: a player without a screen. Speaks the protocol and runs the simulation. */
import { Client, type Room } from '@colyseus/sdk';
import { skirmishMapById } from '@roe/game-data';
import {
  createMatch,
  createSimContext,
  createTickQueue,
  HASH_EVERY,
  hashState,
  matchFingerprint,
  NET_PROTOCOL,
  PROGRESS_EVERY,
  replayTicks,
  ROOM_NAME,
  SAVE_VERSION,
  stepGame,
  type GameState,
  type LobbyAction,
  type LobbyState,
  type MatchSetup,
  type ServerMessages,
  type SimContext,
  type TickMessage,
  type Versions,
} from '@roe/sim';

export const VERSIONS: Versions = { protocol: NET_PROTOCOL, build: 'test', save: SAVE_VERSION };

export interface Options {
  /** Milliseconds a message is held before it is read or sent (in order). */
  delay?: () => number;
  /** Changes what this client computes, to force a desync. */
  tamper?: (state: GameState) => GameState;
  /** The nickname sent when hosting or joining. */
  name?: string;
  /** Pretends to connect from this address (as a proxy would say). */
  address?: string;
  /** The address Cloudflare would report, which a client can't fake. */
  cloudflare?: string;
  /** Never says it has built the match, as a page stuck loading. */
  neverLoads?: boolean;
  /** While true, no progress reports: a page that doesn't keep up. */
  stuck?: () => boolean;
  /** Runs after every tick: what a player's screen would do with the game. */
  afterTick?: (ctx: SimContext, state: GameState, you: string) => void;
}

/** Runs what it is given in order, each after the delay it draws. */
function inOrder(delay: () => number) {
  let chain = Promise.resolve();
  return (run: () => void) => {
    const wait = delay();
    const arrived = new Promise<void>((resolve) => setTimeout(resolve, wait));
    chain = chain.then(() => arrived).then(run);
  };
}

export function headlessClient(url: string, options: Options = {}) {
  const inbound = inOrder(options.delay ?? (() => 0));
  const outbound = inOrder(options.delay ?? (() => 0));
  const queue = createTickQueue();
  /** The state's hash after each `HASH_EVERY`-th tick. */
  const hashes = new Map<number, string>();
  const refused: string[] = [];
  const seen: {
    lobby: LobbyState | null;
    you: string;
    state: GameState | null;
    going: boolean;
    ended: ServerMessages['ended'] | null;
    desync: number | null;
    hold: ServerMessages['hold']['hold'];
    /** Players who left the running match. */
    gone: string[];
    /** The tick a rejoined client replayed up to. */
    replayed: number | null;
    /** Every command run, with the tick it was run in. */
    commands: string[];
    /** The running rematch vote, and whether the room went back to the lobby. */
    votes: readonly string[];
    again: boolean;
    missed: boolean;
    /** Why this client's seat was taken, and whether the lobby was closed. */
    kicked: string | null;
    closed: boolean;
    pausesLeft: number | null;
    names: Record<string, string>;
  } = {
    lobby: null,
    you: '',
    state: null,
    going: false,
    ended: null,
    desync: null,
    hold: null,
    gone: [],
    replayed: null,
    commands: [],
    votes: [],
    again: false,
    missed: false,
    kicked: null,
    closed: false,
    pausesLeft: null,
    names: {},
  };
  let seats: MatchSetup['seats'] = [];
  let reported = false;
  const reportEnd = () => {
    const state = seen.state as GameState;
    if (reported || !seats.every((s) => state.outcome[s.player])) return;
    reported = true;
    send('decided', { result: JSON.stringify(seats.map((s) => state.outcome[s.player])) });
  };
  let room: Room;
  let ctx: SimContext;

  const send = (type: string, message: unknown) =>
    outbound(() => {
      if (type !== 'progress' || !options.stuck?.()) room.send(type, message);
    });

  const step = (tick: TickMessage) => {
    let state = stepGame(ctx, seen.state as GameState, tick.commands).state;
    if (options.tamper) state = options.tamper(state);
    seen.state = state;
    for (const { issuer, command } of tick.commands) {
      seen.commands.push(`${tick.n} ${issuer} ${command.type}`);
    }
    options.afterTick?.(ctx, state, seen.you);
    reportEnd();
    if (tick.n % HASH_EVERY === 0) {
      const hash = hashState(state);
      hashes.set(tick.n, hash);
      send('progress', { tick: tick.n, hash });
    } else if (tick.n % PROGRESS_EVERY === 0) send('progress', { tick: tick.n });
  };
  const run = () => {
    for (let tick = queue.take(); tick; tick = queue.take()) step(tick);
  };

  /** The match from its setup, as a page builds it. */
  const build = (setup: MatchSetup, mapId: string, you: string) => {
    const entry = skirmishMapById(mapId);
    if (!entry) throw new Error('unknown map');
    const match = createMatch(entry.map, entry.settlement, setup);
    const humans = setup.seats.filter((s) => s.controller.kind === 'human');
    ctx = createSimContext(match.world, match.state, { visions: humans.map((s) => s.player) });
    seen.you = you;
    seen.state = match.state;
    seats = setup.seats;
    reported = false;
    queue.resume(0);
    hashes.clear();
    return match;
  };
  /** Asked to rejoin and not yet answered: live ticks mean nothing. */
  let awaiting = false;

  const listen = () => {
    const on = <T extends keyof ServerMessages>(
      type: T,
      handle: (message: ServerMessages[T]) => void,
    ) => room.onMessage(type, (message: ServerMessages[T]) => inbound(() => handle(message)));
    on('lobby', ({ lobby }) => {
      awaiting = false;
      seen.lobby = lobby;
    });
    on('rematch', ({ votes }) => (seen.votes = votes));
    on('again', () => (seen.again = true));
    on('missed', () => (seen.missed = true));
    on('kicked', ({ why }) => (seen.kicked = why));
    on('closed', () => (seen.closed = true));
    on('pauses', ({ left }) => (seen.pausesLeft = left));
    on('refused', ({ why }) => refused.push(why));
    on('start', ({ setup, mapId, you, names }) => {
      seen.names = names;
      const match = build(setup, mapId, you);
      if (!options.neverLoads) send('loaded', { fingerprint: matchFingerprint(match) });
    });
    on('go', () => (seen.going = true));
    on('replay', ({ setup, mapId, you, upTo, commands, hold }) => {
      build(setup, mapId, you);
      for (const tick of replayTicks(upTo, commands)) step(tick);
      queue.resume(upTo);
      awaiting = false;
      seen.going = true;
      seen.hold = hold;
      seen.replayed = upTo;
      send('progress', { tick: upTo });
    });
    on('tick', (tick) => {
      if (awaiting) return;
      if (!queue.push(tick)) send('since', { tick: queue.received });
      else run();
    });
    on('hold', ({ hold }) => (seen.hold = hold));
    on('desync', ({ tick }) => (seen.desync = tick));
    on('gone', ({ player }) => seen.gone.push(player));
    on('ended', (ended) => (seen.ended = ended));
    // As the game does: after a short drop, ask for what was missed.
    room.reconnection.minUptime = 0;
    room.onReconnect(() => send('since', { tick: queue.received }));
  };

  const headers = {
    ...(options.address && { 'x-real-ip': options.address }),
    ...(options.cloudflare && { 'cf-connecting-ip': options.cloudflare }),
  };
  const colyseus = new Client(url, { headers });
  const joinOptions = (versions: Versions) => ({ versions, name: options.name });
  return {
    seen,
    hashes,
    refused,
    get room() {
      return room;
    },
    get code() {
      return room.roomId;
    },
    async host(versions = VERSIONS) {
      room = await colyseus.create(ROOM_NAME, joinOptions(versions));
      listen();
    },
    async join(code: string, versions = VERSIONS) {
      room = await colyseus.joinById(code, joinOptions(versions));
      listen();
    },
    /** A page loaded again: nothing but the token of its seat. */
    async rejoin(token: string, versions = VERSIONS) {
      awaiting = true;
      room = await colyseus.reconnect(token);
      listen();
      send('rejoin', { versions });
    },
    /** Closes the connection as a reload does, and gives the token to come back with. */
    unload() {
      const token = room.reconnectionToken;
      room.reconnection.enabled = false;
      void room.leave(false);
      return token;
    },
    lobby: (action: LobbyAction) => send('lobby', action),
    /** Breaks the connection without leaving, as a network blip does. */
    drop: () => void room.leave(false),
    /** Breaks the connection and never comes back, as a closed tab does. */
    vanish: () => {
      room.reconnection.enabled = false;
      void room.leave(false);
    },
    command: (command: unknown) => send('command', command),
    send,
  };
}

export type HeadlessClient = ReturnType<typeof headlessClient>;

export async function until(condition: () => unknown, what: string, ms = 30_000) {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
