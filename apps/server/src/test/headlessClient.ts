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
  ROOM_NAME,
  SAVE_VERSION,
  stepGame,
  type GameState,
  type LobbyAction,
  type LobbyState,
  type ServerMessages,
  type SimContext,
  type Versions,
} from '@roe/sim';

export const VERSIONS: Versions = { protocol: NET_PROTOCOL, build: 'test', save: SAVE_VERSION };

export interface Options {
  /** Milliseconds a message is held before it is read or sent (in order). */
  delay?: () => number;
  /** Changes what this client computes, to force a desync. */
  tamper?: (state: GameState) => GameState;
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
  } = {
    lobby: null,
    you: '',
    state: null,
    going: false,
    ended: null,
    desync: null,
    hold: null,
    gone: [],
  };
  let room: Room;
  let ctx: SimContext;

  const send = (type: string, message: unknown) => outbound(() => room.send(type, message));

  const run = () => {
    for (let tick = queue.take(); tick; tick = queue.take()) {
      let state = stepGame(ctx, seen.state as GameState, tick.commands).state;
      if (options.tamper) state = options.tamper(state);
      seen.state = state;
      options.afterTick?.(ctx, state, seen.you);
      if (tick.n % HASH_EVERY === 0) {
        const hash = hashState(state);
        hashes.set(tick.n, hash);
        send('progress', { tick: tick.n, hash });
      } else if (tick.n % PROGRESS_EVERY === 0) send('progress', { tick: tick.n });
    }
  };

  const listen = () => {
    const on = <T extends keyof ServerMessages>(
      type: T,
      handle: (message: ServerMessages[T]) => void,
    ) => room.onMessage(type, (message: ServerMessages[T]) => inbound(() => handle(message)));
    on('lobby', ({ lobby }) => (seen.lobby = lobby));
    on('refused', ({ why }) => refused.push(why));
    on('start', ({ setup, mapId, you }) => {
      const entry = skirmishMapById(mapId);
      if (!entry) throw new Error('unknown map');
      const match = createMatch(entry.map, entry.settlement, setup);
      const humans = setup.seats.filter((s) => s.controller.kind === 'human');
      ctx = createSimContext(match.world, match.state, { visions: humans.map((s) => s.player) });
      seen.you = you;
      seen.state = match.state;
      send('loaded', { fingerprint: matchFingerprint(match) });
    });
    on('go', () => (seen.going = true));
    on('tick', (tick) => {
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

  const colyseus = new Client(url);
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
      room = await colyseus.create(ROOM_NAME, { versions });
      listen();
    },
    async join(code: string, versions = VERSIONS) {
      room = await colyseus.joinById(code, { versions });
      listen();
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
