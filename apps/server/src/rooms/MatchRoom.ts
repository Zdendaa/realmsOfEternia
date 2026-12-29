import {
  matchMaker,
  Room,
  ServerError,
  type AuthContext,
  type Client,
  type Deferred,
} from '@colyseus/core';
import { MAX_PLAYERS, SIMULATION_TICK_MS, type PlayerId } from '@roe/shared';
import {
  applyLobbyAction,
  cleanName,
  createLobby,
  createRelay,
  humanPlayerId,
  joinLobby,
  IDLE_LOBBY_SECONDS,
  leaveLobby,
  LOADING_SECONDS,
  lobbyNames,
  lobbySetup,
  lobbySummary,
  NET_PROTOCOL,
  PAUSE_SECONDS,
  PUBLIC_PAUSES,
  parseLobbyAction,
  readyUp,
  RECONNECT_SECONDS,
  rematchLobby,
  REMATCH_SECONDS,
  STALL_SECONDS,
  type ClientMessages,
  type EndReason,
  type Hold,
  type LobbyState,
  type MatchSetup,
  type Relay,
  type ServerMessages,
  type Versions,
} from '@roe/sim';
import { config } from '../config.js';

/** Letters and digits that can't be mistaken for each other when read out. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

const randomCode = () =>
  Array.from(
    { length: CODE_LENGTH },
    () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)],
  ).join('');

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function versionsOf(options: unknown): Versions | null {
  const versions = isObject(options) ? options.versions : null;
  if (!isObject(versions)) return null;
  const { protocol, build, save } = versions;
  return typeof protocol === 'number' && typeof build === 'string' && typeof save === 'number'
    ? { protocol, build, save }
    : null;
}

type Phase = 'lobby' | 'loading' | 'running' | 'over';

const nameOf = (options: unknown) => cleanName(isObject(options) ? options.name : '');

/**
 * One game: a lobby, then a lockstep relay, and after a rematch vote the lobby again (`createRelay`). The room never runs the
 * simulation. Who a client is comes from its network session, never from a message. The
 * room's id is the code people type to join; a public lobby is also listed (`GET /games`).
 */
export class MatchRoom extends Room {
  /** Milliseconds between ticks; tests run faster. */
  static tickMs = SIMULATION_TICK_MS;
  /** How long a dropped player's seat is held; tests wait less. */
  static reconnectSeconds = RECONNECT_SECONDS;

  /** How long a rematch vote and the way back to the lobby may take; tests wait less. */
  static rematchSeconds = REMATCH_SECONDS;
  /** The limits of `messages.ts`; tests wait less. */
  static idleSeconds = IDLE_LOBBY_SECONDS;
  static loadingSeconds = LOADING_SECONDS;
  static stallSeconds = STALL_SECONDS;
  static pauseSeconds = PAUSE_SECONDS;
  static maxRooms = config.maxRooms;
  static maxRoomsPerAddress = config.maxRoomsPerAddress;

  /** Every room there is, with the address that opened it. */
  private static readonly rooms = new Map<MatchRoom, string | null>();

  override maxClients = MAX_PLAYERS;
  private phase: Phase = 'lobby';
  private lobby!: LobbyState;
  private versions!: Versions;
  /** Each session's start slot: its seat in the lobby and, from it, its player id. */
  private readonly seats = new Map<string, number>();
  private relay: Relay | null = null;
  /** What the running match was built from, for a page that has to build it again. */
  private match: {
    setup: MatchSetup;
    mapId: string;
    names: Record<PlayerId, string>;
  } | null = null;
  /** Where each session connected from, and who the host has sent away. */
  private readonly addresses = new Map<string, string>();
  private readonly banned = new Set<string>();
  /** The running countdown of the lobby or the loading screen. */
  private limit: { clear: () => void } | null = null;
  /** Who the match is waiting for because they don't keep up, and since when. */
  private stall: { player: PlayerId; at: number; since: number } | null = null;
  /** When a pause of a public game ends by itself, and what each slot has left. */
  private pauseEnds: number | null = null;
  private readonly pausesUsed = new Map<number, number>();
  private readonly fingerprints = new Map<string, string>();
  private paused: PlayerId | null = null;
  private readonly dropped = new Map<PlayerId, number>();
  private sentHold = 'null';
  /** Held seats of people whose connection broke, to take back when they miss a rematch. */
  private readonly holds = new Map<number, Deferred<Client>>();
  /** What each slot's page says the decided match came to. */
  private readonly results = new Map<number, string>();
  private readonly votes = new Set<number>();
  /** While a rematch vote runs: when it ends (ms since 1970). */
  private voteEnds: { at: number; timer: { clear: () => void } } | null = null;
  /** Voters whose page hasn't come back to the lobby yet. */
  private readonly returning = new Set<number>();
  /** The host hasn't changed the rematch: who comes back is ready, as they voted. */
  private unchanged = false;

  override async onCreate(options: unknown) {
    const versions = versionsOf(options);
    if (!versions || versions.protocol !== NET_PROTOCOL) {
      throw new ServerError(4001, 'version');
    }
    if (MatchRoom.rooms.size >= MatchRoom.maxRooms) throw new ServerError(4005, 'busy');
    MatchRoom.rooms.set(this, null);
    this.versions = versions;
    let code = randomCode();
    while ((await matchMaker.query({ roomId: code })).length > 0) code = randomCode();
    this.roomId = code;
    // Joined by code only, until the host makes it public.
    await this.setPrivate();
    this.lobby = createLobby(Math.floor(Math.random() * 1_000_000), undefined, nameOf(options));
    this.expireIdle();

    this.on('lobby', (slot, message, client) => this.onLobby(slot, message, client));
    this.on('loaded', (_slot, message, client) => this.onLoaded(client, message));
    this.on('command', (slot, message) => {
      if (this.phase === 'running' && !this.paused) {
        this.relay?.command(humanPlayerId(slot), message);
      }
    });
    this.on('progress', (slot, message) => {
      if (this.phase !== 'running' || !isObject(message)) return;
      const { tick, hash } = message;
      const desync = this.relay?.progress(
        humanPlayerId(slot),
        Number(tick),
        typeof hash === 'string' ? hash : undefined,
      );
      this.checkSync(desync);
    });
    this.on('pause', (slot, message, client) => {
      if (this.phase !== 'running' || !isObject(message)) return;
      if (message.paused !== true) this.resume();
      else if (!this.paused) this.pause(slot, client);
      this.announceHold();
    });
    this.on('rejoin', (slot, message, client) => this.onRejoin(slot, message, client));
    this.on('decided', (slot, message) => {
      if (this.phase !== 'running' || !isObject(message)) return;
      this.results.set(slot, String(message.result));
      this.countVotes();
    });
    this.on('rematch', (slot) => {
      if (this.phase !== 'running' || this.votes.has(slot)) return;
      this.votes.add(slot);
      this.countVotes();
    });
    this.on('since', (_slot, message, client) => {
      if (!this.relay || !isObject(message)) return;
      for (const tick of this.relay.since(Number(message.tick))) client.send('tick', tick);
      client.send('hold', { hold: this.hold() });
    });
  }

  override onDispose() {
    MatchRoom.rooms.delete(this);
  }

  override onAuth(client: Client, options: unknown, context: AuthContext) {
    const origin = context.headers.get('origin');
    if (origin && config.allowedOrigins.length > 0 && !config.allowedOrigins.includes(origin)) {
      throw new ServerError(4003, 'origin');
    }
    if (!this.sameVersions(options)) throw new ServerError(4001, 'version');
    // Render is behind Cloudflare, which writes this one itself. `context.ip` comes from
    // headers a client can set.
    const address = String(context.headers.get('cf-connecting-ip') ?? context.ip ?? '');
    if (this.banned.has(address)) throw new ServerError(4007, 'kicked');
    // The first to come is who opened the room.
    if (MatchRoom.rooms.get(this) === null) {
      const theirs = [...MatchRoom.rooms.values()].filter((other) => other === address);
      if (theirs.length >= MatchRoom.maxRoomsPerAddress) throw new ServerError(4006, 'limit');
      MatchRoom.rooms.set(this, address);
    }
    this.addresses.set(client.sessionId, address);
    return true;
  }

  private sameVersions(options: unknown): boolean {
    const theirs = versionsOf(options);
    return (
      theirs !== null &&
      theirs.protocol === this.versions.protocol &&
      theirs.build === this.versions.build &&
      theirs.save === this.versions.save
    );
  }

  override onJoin(client: Client, options?: unknown) {
    if (this.phase !== 'lobby') throw new ServerError(4002, 'started');
    let slot = this.lobby.host;
    if (this.seats.size > 0) {
      const joined = joinLobby(this.lobby, nameOf(options));
      if (!joined) throw new ServerError(4002, 'full');
      this.lobby = joined.lobby;
      slot = joined.slot;
    }
    this.seats.set(client.sessionId, slot);
    this.expireIdle();
    // The joiner's handlers aren't attached yet: send once the join has gone out.
    this.clock.setTimeout(() => this.sendLobby(), 0);
    console.log(`[match ${this.roomId}] ${humanPlayerId(slot)} joined`);
  }

  /** A broken connection: hold the seat and wait. */
  override onDrop(client: Client) {
    const slot = this.seats.get(client.sessionId);
    if (slot === undefined || this.phase === 'over') return;
    if (this.phase === 'running') {
      this.dropped.set(humanPlayerId(slot), Date.now() + MatchRoom.reconnectSeconds * 1000);
      this.announceHold();
      this.holdSeat(client, slot, MatchRoom.reconnectSeconds);
    } else if (this.phase === 'lobby' && this.returning.has(slot)) {
      // The page is being loaded anew for the rematch.
      this.holdSeat(client, slot, MatchRoom.rematchSeconds);
    }
    // Otherwise a lobby or a loading screen is simply joined again.
  }

  private holdSeat(client: Client, slot: number, seconds: number) {
    const held = this.allowReconnection(client, seconds);
    this.holds.set(slot, held);
    held.catch(() => undefined);
  }

  override onReconnect(client: Client) {
    const slot = this.seats.get(client.sessionId);
    if (slot === undefined) return;
    this.holds.delete(slot);
    this.dropped.delete(humanPlayerId(slot));
    this.announceHold();
    // Away when the room went back to the lobby. (A loaded-anew page isn't listening yet.)
    if (this.phase === 'lobby' && this.returning.has(slot)) client.send('again', {});
  }

  /**
   * Gone for good: in the lobby the seat frees up; in a running match the player
   * surrenders and the others play on; while loading there is no match yet, so it ends.
   */
  override onLeave(client: Client) {
    const slot = this.seats.get(client.sessionId);
    if (slot === undefined) return;
    this.seats.delete(client.sessionId);
    this.holds.delete(slot);
    this.returning.delete(slot);
    this.votes.delete(slot);
    console.log(`[match ${this.roomId}] ${humanPlayerId(slot)} left`);
    if (this.phase === 'lobby') {
      this.lobby = leaveLobby(this.lobby, slot);
      this.expireIdle();
      this.sendLobby();
    } else if (this.phase === 'loading') {
      this.end('left', humanPlayerId(slot));
    } else if (this.phase === 'running' && this.relay) {
      this.drop(humanPlayerId(slot), this.relay);
    }
  }

  /** Takes a player out of a running match. */
  private drop(player: PlayerId, relay: Relay) {
    this.dropped.delete(player);
    if (this.paused === player) this.resume();
    const desync = relay.leave(player);
    this.say('gone', { player });
    this.checkSync(desync);
    this.announceHold();
    this.countVotes();
  }

  /** Every person still here has reported the same end. */
  private decided(): boolean {
    const results = [...this.seats.values()].map((slot) => this.results.get(slot));
    return results.length > 0 && results[0] !== undefined && new Set(results).size === 1;
  }

  /** A rematch of a decided match: when the last vote is in, back to the lobby. */
  private countVotes() {
    if (this.phase !== 'running' || this.votes.size === 0 || !this.decided()) return;
    const slots = [...this.seats.values()];
    if (slots.every((slot) => this.votes.has(slot))) return this.backToLobby();
    const seconds = MatchRoom.rematchSeconds;
    this.voteEnds ??= {
      at: Date.now() + seconds * 1000,
      timer: this.clock.setTimeout(() => this.closeVote(), seconds * 1000),
    };
    this.say('rematch', this.tally(this.voteEnds.at));
  }

  private tally(ends: number) {
    const votes = [...this.votes].sort().map(humanPlayerId);
    return { votes, seconds: Math.max(0, Math.ceil((ends - Date.now()) / 1000)) };
  }

  /** The vote's time is up: who hasn't voted gives up their seat. */
  private closeVote() {
    for (const [sessionId, slot] of [...this.seats]) {
      if (this.votes.has(slot)) continue;
      this.evict(sessionId, slot, (client) => client.send('missed', {}));
    }
    this.countVotes();
  }

  /** Takes a seat away: whoever holds it is told why and disconnected. */
  private evict(sessionId: string, slot: number, tell: (client: Client) => void) {
    this.seats.delete(sessionId);
    this.returning.delete(slot);
    this.votes.delete(slot);
    this.dropped.delete(humanPlayerId(slot));
    const client = this.clients.find((c) => c.sessionId === sessionId);
    const held = this.holds.get(slot);
    this.holds.delete(slot);
    if (held) held.reject(new ServerError(4004, 'gone'));
    else if (client) {
      tell(client);
      client.leave();
    }
  }

  private sessionOf(slot: number): string | undefined {
    return [...this.seats].find(([, taken]) => taken === slot)?.[0];
  }

  /** (Re)starts the countdown after which an untouched lobby closes. */
  private expireIdle() {
    this.limit?.clear();
    this.limit = this.clock.setTimeout(() => {
      if (this.phase !== 'lobby') return;
      // Nobody is to be seated or told about anybody leaving any more.
      this.phase = 'over';
      this.say('closed', {});
      void this.disconnect();
    }, MatchRoom.idleSeconds * 1000);
  }

  /** Ends the match if somebody hasn't built it in time. */
  private expireLoading() {
    this.limit?.clear();
    this.limit = this.clock.setTimeout(() => {
      if (this.phase !== 'loading') return;
      const late = [...this.seats].find(([sessionId]) => !this.fingerprints.has(sessionId));
      this.end('left', late && humanPlayerId(late[1]));
    }, MatchRoom.loadingSeconds * 1000);
  }

  /** A public game limits how often and how long each person may stop it. */
  private pause(slot: number, client: Client) {
    if (this.lobby.public) {
      const used = this.pausesUsed.get(slot) ?? 0;
      if (used >= PUBLIC_PAUSES) return client.send('pauses', { left: 0 });
      this.pausesUsed.set(slot, used + 1);
      this.pauseEnds = Date.now() + MatchRoom.pauseSeconds * 1000;
      client.send('pauses', { left: PUBLIC_PAUSES - used - 1 });
    }
    this.paused = humanPlayerId(slot);
  }

  private resume() {
    this.paused = null;
    this.pauseEnds = null;
  }

  /**
   * Who doesn't keep up (or never finishes catching up) for too long is counted as having
   * left, so the others aren't held for good.
   */
  private dropStalled() {
    const hold = this.hold();
    if (!this.relay || (hold?.kind !== 'behind' && hold?.kind !== 'rejoining')) {
      this.stall = null;
      return;
    }
    // A replay takes long for a long match: only standing still counts there.
    const at = hold.kind === 'rejoining' ? this.relay.reached(hold.player) : 0;
    if (this.stall?.player !== hold.player || at > this.stall.at) {
      this.stall = { player: hold.player, at, since: Date.now() };
      return;
    }
    if (Date.now() - this.stall.since < MatchRoom.stallSeconds * 1000) return;
    this.stall = null;
    const slot = [...this.seats.values()].find((s) => humanPlayerId(s) === hold.player);
    const sessionId = slot === undefined ? undefined : this.sessionOf(slot);
    if (slot === undefined || sessionId === undefined) return;
    this.evict(sessionId, slot, (client) => client.send('kicked', { why: 'slow' }));
    this.drop(hold.player, this.relay);
  }

  /** Keeps the list of public games in step with the lobby. */
  private publish() {
    const listed = this.phase === 'lobby' && this.lobby.public === true;
    void this.setMatchmaking({
      private: !listed,
      metadata: listed ? { ...lobbySummary(this.lobby), versions: this.versions } : {},
    });
  }

  private backToLobby() {
    this.voteEnds?.timer.clear();
    this.voteEnds = null;
    // The tick timer keeps running (`tick` does nothing in a lobby): the room's clock
    // stops for good if it is cleared.
    this.phase = 'lobby';
    this.relay = null;
    this.match = null;
    this.resume();
    this.stall = null;
    this.pausesUsed.clear();
    this.sentHold = 'null';
    this.fingerprints.clear();
    this.dropped.clear();
    this.results.clear();
    this.votes.clear();
    const present = new Set(this.seats.values());
    for (const slot of present) this.returning.add(slot);
    const seed = Math.floor(Math.random() * 1_000_000);
    this.lobby = rematchLobby(this.lobby, present, seed);
    this.unchanged = true;
    this.expireIdle();
    void this.unlock();
    this.publish();
    this.say('again', {});
  }

  private checkSync(desync: number | null | undefined) {
    if (desync === null || desync === undefined) return;
    this.say('desync', { tick: desync });
    this.end('desync');
  }

  private on(
    type: keyof ClientMessages,
    handle: (slot: number, message: unknown, client: Client) => void,
  ) {
    this.onMessage(type, (client: Client, message: unknown) => {
      const slot = this.seats.get(client.sessionId);
      if (slot !== undefined) handle(slot, message, client);
    });
  }

  private say<T extends keyof ServerMessages>(type: T, message: ServerMessages[T]) {
    this.broadcast(type, message);
  }

  private sendLobby() {
    if (this.phase !== 'lobby') return;
    this.publish();
    for (const client of this.clients) {
      const you = this.seats.get(client.sessionId);
      // Who is still on the finished match's page gets it after loading anew.
      if (you !== undefined && !this.returning.has(you)) {
        client.send('lobby', { lobby: this.lobby, you });
      }
    }
  }

  private onLobby(slot: number, message: unknown, client: Client) {
    const action = parseLobbyAction(message);
    if (this.phase !== 'lobby' || !action) return;
    // Looked up before the lobby forgets the seat.
    const target = action.type === 'kick' ? this.sessionOf(action.slot) : undefined;
    const applied = applyLobbyAction(this.lobby, slot, action);
    if (!applied.ok) return client.send('refused', { why: applied.why });
    // A change of the match itself; asking to start too early is none.
    const ofTheMatch = action.type !== 'me' && action.type !== 'public';
    if (ofTheMatch && applied.lobby !== this.lobby) this.unchanged = false;
    this.lobby = applied.lobby;
    this.expireIdle();
    if (action.type === 'kick' && target !== undefined) {
      const address = this.addresses.get(target);
      // Not the host's own: they may share it (one household).
      if (address !== undefined && address !== this.addresses.get(client.sessionId)) {
        this.banned.add(address);
      }
      this.evict(target, action.slot, (kicked) => kicked.send('kicked', { why: 'host' }));
    }
    if (action.type !== 'start') return this.sendLobby();
    const start = lobbySetup(this.lobby);
    if (!start.ok) return client.send('refused', { why: start.why });
    this.phase = 'loading';
    this.match = { setup: start.setup, mapId: this.lobby.mapId, names: lobbyNames(this.lobby) };
    void this.lock();
    this.publish();
    this.expireLoading();
    for (const each of this.clients) {
      const mine = this.seats.get(each.sessionId);
      if (mine === undefined) continue;
      const you = humanPlayerId(mine);
      each.send('start', { ...this.match, you });
    }
  }

  /**
   * A reconnected page that has lost the match. A reconnect skips `onAuth`, so the build
   * is compared here.
   */
  private onRejoin(slot: number, message: unknown, client: Client) {
    if (!this.sameVersions(message)) return client.send('refused', { why: 'version' });
    if (this.phase === 'lobby') {
      if (this.returning.delete(slot) && this.unchanged) this.lobby = readyUp(this.lobby, slot);
      return this.sendLobby();
    }
    const you = humanPlayerId(slot);
    const replay = this.phase === 'running' && this.relay?.rejoin(you);
    if (!replay || !this.match) return client.send('refused', { why: 'over' });
    client.send('replay', { ...this.match, you, ...replay, hold: this.hold() });
    if (this.lobby.public) {
      client.send('pauses', { left: PUBLIC_PAUSES - (this.pausesUsed.get(slot) ?? 0) });
    }
    this.announceHold();
    if (this.voteEnds) client.send('rematch', this.tally(this.voteEnds.at));
  }

  private onLoaded(client: Client, message: unknown) {
    if (this.phase !== 'loading' || !isObject(message)) return;
    this.fingerprints.set(client.sessionId, String(message.fingerprint));
    if (this.fingerprints.size < this.seats.size) return;
    if (new Set(this.fingerprints.values()).size > 1) return this.end('mismatch');
    this.phase = 'running';
    this.limit?.clear();
    this.relay = createRelay([...this.seats.values()].sort().map(humanPlayerId));
    this.say('go', {});
    this.setSimulationInterval(() => this.tick(), MatchRoom.tickMs);
  }

  private hold(): Hold | null {
    const [drop] = this.dropped;
    if (drop) {
      const [player, until] = drop;
      return { kind: 'dropped', player, seconds: Math.ceil((until - Date.now()) / 1000) };
    }
    const rejoining = this.relay?.rejoining();
    if (rejoining) return { kind: 'rejoining', player: rejoining };
    if (this.paused) {
      const ends = this.pauseEnds;
      const left = ends === null ? {} : { seconds: Math.ceil((ends - Date.now()) / 1000) };
      return { kind: 'paused', by: this.paused, ...left };
    }
    const behind = this.relay?.behind();
    return behind ? { kind: 'behind', player: behind } : null;
  }

  /** Tells everyone when the reason for waiting changes. */
  private announceHold() {
    const hold = this.hold();
    // The countdown runs on the clients.
    const key = JSON.stringify(hold && 'seconds' in hold ? { ...hold, seconds: 0 } : hold);
    if (key !== this.sentHold) this.say('hold', { hold });
    this.sentHold = key;
  }

  private tick() {
    if (this.phase !== 'running' || !this.relay) return;
    if (this.pauseEnds !== null && Date.now() >= this.pauseEnds) this.resume();
    this.dropStalled();
    this.announceHold();
    if (this.sentHold === 'null') this.say('tick', this.relay.tick());
  }

  private end(reason: EndReason, player?: PlayerId) {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.say('ended', { reason, player });
    void this.lock();
  }
}
