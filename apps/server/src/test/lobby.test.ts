/** The public lobby and what keeps strangers in check, against a real server. */
import { GAMES_PATH, type GameListing } from '@roe/sim';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MatchRoom } from '../rooms/MatchRoom.js';
import { createServer } from '../server.js';
import {
  headlessClient,
  until,
  VERSIONS,
  type HeadlessClient,
  type Options,
} from './headlessClient.js';

// Not the ports of the other test file, which runs at the same time.
const PORT = 2900 + Math.floor(Math.random() * 300);
const URL = `ws://localhost:${PORT}`;
let server: ReturnType<typeof createServer>;
const limits = { ...MatchRoom };
const open: HeadlessClient[] = [];

beforeAll(async () => {
  server = createServer();
  await server.listen(PORT);
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
});
afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.room?.connection.isOpen && c.room.leave()));
  await listed(0);
  Object.assign(MatchRoom, limits);
});

const client = (options: Options = {}) => {
  const made = headlessClient(URL, options);
  open.push(made);
  return made;
};

async function games(): Promise<GameListing[]> {
  const answer = await fetch(`http://localhost:${PORT}${GAMES_PATH}`);
  return (await answer.json()) as GameListing[];
}

/** Asks for the list until it is as wanted. */
async function eventually(wanted: (games: GameListing[]) => boolean) {
  let now: GameListing[] = [];
  for (let i = 0; i < 400; i++) {
    now = await games();
    if (wanted(now)) return now;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`the list stayed ${JSON.stringify(now)}`);
}

const listed = (count: number) => eventually((now) => now.length === count);

const kinds = (c: HeadlessClient) => c.seen.lobby?.slots.map((s) => s.kind);
const reached = (c: HeadlessClient) => c.seen.state?.tick ?? 0;

/** A public lobby of `people`, everyone ready. */
async function lobbyOf(people: number, options: Options[] = []) {
  const clients = Array.from({ length: people }, (_, i) => client(options[i]));
  const [host, ...others] = clients as [HeadlessClient, ...HeadlessClient[]];
  await host.host();
  host.lobby({ type: 'public', on: true });
  for (let slot = 2; slot < people; slot++) host.lobby({ type: 'slot', slot, kind: 'open' });
  await until(() => kinds(host)?.filter((k) => k === 'open').length === people - 1, 'seats');
  for (const other of others) {
    await other.join(host.code);
    other.lobby({ type: 'me', ready: true });
  }
  await until(
    () => host.seen.lobby?.slots.filter((s) => s.kind === 'human' && s.ready).length === people - 1,
    'ready',
  );
  return clients;
}

async function running(people: number, options: Options[] = []) {
  const clients = await lobbyOf(people, options);
  clients[0]?.lobby({ type: 'start' });
  await until(() => clients.every((c) => c.seen.going), 'all loaded');
  return clients as [HeadlessClient, HeadlessClient, HeadlessClient, HeadlessClient];
}

describe('the public lobby', () => {
  it('lists only public games still in the lobby, as the host has set them', async () => {
    const host = client({ name: '  Ann \u200b ' });
    await host.host();
    await until(() => host.seen.lobby, 'the lobby');
    expect(await games()).toEqual([]);

    host.lobby({ type: 'public', on: true });
    const [game] = await listed(1);
    expect(game).toMatchObject({ code: host.code, host: 'Ann', raids: false, versions: VERSIONS });
    expect(game?.seats.map((s) => s.kind)).toEqual(['human', 'open']);

    host.lobby({ type: 'slot', slot: 2, kind: 'ai', faction: 'orc', difficulty: 'hard' });
    const [changed] = await eventually(([g]) => g?.seats.length === 3);
    expect(changed?.seats[2]).toEqual({
      kind: 'ai',
      faction: 'orc',
      team: 3,
      difficulty: 'hard',
    });

    host.lobby({ type: 'public', on: false });
    await listed(0);
  });

  it('is joined from the list, and leaves it once the match starts', async () => {
    const host = client({ name: 'Ann' });
    await host.host();
    host.lobby({ type: 'public', on: true });
    const [game] = await listed(1);
    const guest = client({ name: 'x'.repeat(40) });
    await guest.join(game?.code ?? '');
    guest.lobby({ type: 'me', ready: true });
    await eventually(([g]) => g?.seats.every((s) => s.kind === 'human') === true);
    await until(() => {
      const seat = host.seen.lobby?.slots[1];
      return seat?.kind === 'human' && seat.ready;
    }, 'ready');
    host.lobby({ type: 'start' });
    await listed(0);
    await until(() => host.seen.going && guest.seen.going, 'the match');
    expect(guest.seen.names).toEqual({ p1: 'Ann', p2: 'x'.repeat(16) });
  });

  it('lets the host send a person away, who then can’t come back', async () => {
    const [host, guest] = (await lobbyOf(2, [
      { address: '10.0.0.1' },
      { address: '10.0.0.2' },
    ])) as [HeadlessClient, HeadlessClient];
    // Not theirs to do.
    guest.lobby({ type: 'kick', slot: 0 });
    await until(() => guest.refused.length === 1, 'the refusal');
    host.lobby({ type: 'kick', slot: 1 });
    await until(() => guest.seen.kicked && kinds(host)?.[1] === 'open', 'the kick');
    expect(guest.seen.kicked).toBe('host');
    await expect(client({ address: '10.0.0.2' }).join(host.code)).rejects.toThrow(/kicked/);
    const other = client({ address: '10.0.0.3' });
    await other.join(host.code);
    await until(() => kinds(host)?.[1] === 'human', 'somebody else');
  });

  it('closes a lobby nobody touches', async () => {
    MatchRoom.idleSeconds = 1;
    const host = client();
    await host.host();
    host.lobby({ type: 'public', on: true });
    await listed(1);
    await until(() => host.seen.closed, 'the closing', 5000);
    await listed(0);
  });

  it('gives up on a page that never finishes loading', async () => {
    MatchRoom.loadingSeconds = 1;
    const [host] = (await lobbyOf(2, [{}, { neverLoads: true }])) as [HeadlessClient];
    host.lobby({ type: 'start' });
    await until(() => host.seen.ended, 'the end', 5000);
    expect(host.seen.ended).toEqual({ reason: 'left', player: 'p2' });
  });

  it('counts who doesn’t keep up as gone, and goes on for the others', async () => {
    MatchRoom.tickMs = 2;
    MatchRoom.stallSeconds = 1;
    let stuck = false;
    const [host, second, third] = await running(3, [{}, {}, { stuck: () => stuck }]);
    await until(() => reached(third) > 60, 'the match to run');
    stuck = true;
    await until(() => host.seen.hold?.kind === 'behind', 'the wait');
    await until(() => host.seen.state?.outcome.p3, 'the surrender', 10_000);
    expect(third.seen.kicked).toBe('slow');
    expect(host.seen.gone).toEqual(['p3']);
    const at = reached(host);
    await until(() => reached(host) > at + 100 && reached(second) > at + 100, 'both to go on');
    expect(host.seen.ended).toBeNull();
    expect(host.seen.desync).toBeNull();
  });

  it('gives up on a rejoined page that never catches up', async () => {
    MatchRoom.tickMs = 2;
    MatchRoom.stallSeconds = 1;
    const [host, second] = await running(2);
    await until(() => reached(second) > 60, 'the match to run');
    const again = client({ stuck: () => true });
    await again.rejoin(second.unload());
    await until(() => host.seen.gone.includes('p2'), 'the seat to be given up', 10_000);
    expect(again.seen.kicked).toBe('slow');
  });

  it('limits how often and how long a public game is paused', async () => {
    MatchRoom.tickMs = 2;
    MatchRoom.pauseSeconds = 1;
    const [host, second] = await running(2);
    for (let left = 2; left >= 0; left--) {
      second.send('pause', { paused: true });
      await until(() => host.seen.hold?.kind === 'paused', 'the pause');
      expect(second.seen.pausesLeft).toBe(left);
      // Nobody resumes: the first time it ends by itself.
      if (left < 2) second.send('pause', { paused: false });
      await until(() => !host.seen.hold, 'the game to go on', 5000);
    }
    const at = reached(host);
    second.send('pause', { paused: true });
    await until(() => reached(host) > at + 100, 'no more pauses');
    expect(host.seen.hold).toBeNull();
    // Each person has their own.
    host.send('pause', { paused: true });
    await until(() => host.seen.pausesLeft === 2, 'the host’s pause');
  });

  it('goes by the address Cloudflare reports, whatever else a client claims', async () => {
    MatchRoom.maxRoomsPerAddress = 1;
    await client({ cloudflare: '10.0.2.1', address: '10.0.2.2' }).host();
    const again = client({ cloudflare: '10.0.2.1', address: '10.0.2.3' });
    await expect(again.host()).rejects.toThrow(/limit/);
    await client({ cloudflare: '10.0.2.4', address: '10.0.2.2' }).host();
  });

  it('limits the games of one address and of the server', async () => {
    MatchRoom.maxRoomsPerAddress = 2;
    const from = (address: string) => client({ address });
    await from('10.0.1.1').host();
    await from('10.0.1.1').host();
    await expect(from('10.0.1.1').host()).rejects.toThrow(/limit/);
    const other = from('10.0.1.2');
    await other.host();
    MatchRoom.maxRooms = 3;
    await expect(from('10.0.1.3').host()).rejects.toThrow(/busy/);
    // Closing one makes room again.
    await other.room.leave();
    await new Promise((resolve) => setTimeout(resolve, 100));
    await from('10.0.1.3').host();
  });
});
