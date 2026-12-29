/**
 * Two headless clients play through a real server on this machine: the games must stay
 * identical whatever the network's delays.
 */
import { createRng, randomRange } from '@roe/shared';
import { findCutOff, planWall, validateCommand, type GameState, type SimContext } from '@roe/sim';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchRoom } from '../rooms/MatchRoom.js';
import { createServer } from '../server.js';
import {
  headlessClient,
  until,
  VERSIONS,
  type HeadlessClient,
  type Options,
} from './headlessClient.js';

const PORT = 2600 + Math.floor(Math.random() * 300);
const URL = `ws://localhost:${PORT}`;
let server: ReturnType<typeof createServer>;

beforeAll(async () => {
  server = createServer();
  await server.listen(PORT);
});
afterAll(async () => {
  await server.gracefullyShutdown(false);
});

/** A host and a friend, both ready, with a computer player on each side. */
async function start(a: Options = {}, b: Options = {}) {
  const host = headlessClient(URL, a);
  const friend = headlessClient(URL, b);
  await host.host();
  await friend.join(host.code);
  host.lobby({ type: 'slot', slot: 2, kind: 'ai', difficulty: 'hard' });
  host.lobby({ type: 'slot', slot: 3, kind: 'ai', faction: 'orc' });
  host.lobby({ type: 'team', slot: 2, team: 1 });
  host.lobby({ type: 'team', slot: 3, team: 2 });
  await until(() => host.seen.lobby?.slots[3]?.kind === 'ai', 'the computer players');
  friend.lobby({ type: 'me', faction: 'orc', ready: true });
  await until(() => {
    const seat = host.seen.lobby?.slots[1];
    return seat?.kind === 'human' && seat.ready;
  }, 'ready');
  host.lobby({ type: 'start' });
  await until(() => host.seen.going && friend.seen.going, 'both loaded');
  return { host, friend };
}

/** Random orders, sensible or not, like a busy player's. */
function orders(seed: number, client: HeadlessClient) {
  const rng = createRng(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  return () => {
    const state = client.seen.state as GameState;
    const you = client.seen.you;
    const mine = state.units.filter((u) => u.ownerId === you);
    const hall = state.buildings.find((b) => b.ownerId === you);
    const unit = pick(mine);
    if (!unit || !hall) return;
    const x = Math.round(hall.x + randomRange(rng, -25, 25));
    const z = Math.round(hall.z + randomRange(rng, -25, 25));
    const unitIds = mine.filter(() => rng() < 0.3).map((u) => u.id);
    client.command(
      pick([
        { type: 'moveUnits', unitIds, x, z },
        { type: 'attackMove', unitIds, x, z },
        { type: 'placeBuilding', building: 'house', x, z, quarterTurns: 0 },
        { type: 'placeWall', building: 'palisade', from: { x, z }, to: { x: x + 4, z } },
        { type: 'trainSerf', buildingId: hall.id },
        { type: 'stopUnits', unitIds },
      ]),
    );
  };
}

/** What a screen does between ticks: checks under the pointer, never changing the game. */
function hovering(seed: number) {
  const rng = createRng(seed);
  return (ctx: SimContext, state: GameState, you: string) => {
    const x = Math.round(randomRange(rng, -100, 100));
    const z = Math.round(randomRange(rng, -100, 100));
    validateCommand(ctx, state, you, {
      type: 'placeBuilding',
      building: 'house',
      x,
      z,
      quarterTurns: 1,
    });
    if (rng() < 0.05) {
      const plan = planWall(ctx.world, state, 'palisade', { x, z }, { x: x + 8, z });
      findCutOff(ctx, state, you, 'palisade', plan.segments);
    }
  };
}

async function play(host: HeadlessClient, friend: HeadlessClient, ticks: number) {
  const giveA = orders(1, host);
  const giveB = orders(2, friend);
  let given = 0;
  let last = 0;
  await until(
    () => {
      const tick = host.seen.state?.tick ?? 0;
      // A few orders a second from each.
      if (tick - last >= 8) {
        last = tick;
        giveA();
        giveB();
        given += 2;
      }
      return tick >= ticks && (friend.seen.state?.tick ?? 0) >= ticks;
    },
    `${ticks} ticks`,
    20 * 60_000,
  );
  return given;
}

/** The checkpoints both reached, and whether they agree. */
function compare(a: HeadlessClient, b: HeadlessClient, upTo: number) {
  const at = [...a.hashes.keys()].filter((n) => n <= upTo && b.hashes.has(n));
  expect(at.length).toBe(Math.floor(upTo / 50));
  expect(at.filter((n) => a.hashes.get(n) !== b.hashes.get(n))).toEqual([]);
}

describe('lockstep over a real server', () => {
  it('keeps two games identical through 20,000 ticks of orders, late and uneven', async () => {
    MatchRoom.tickMs = 1;
    const rng = createRng(9);
    const delay = () => (rng() < 0.01 ? randomRange(rng, 20, 60) : randomRange(rng, 0, 4));
    const { host, friend } = await start(
      { delay, afterTick: hovering(3) },
      { delay: () => delay() * 1.5 },
    );
    const given = await play(host, friend, 20_000);
    expect(given).toBeGreaterThan(400);
    compare(host, friend, 20_000);
    expect(host.seen.desync).toBeNull();
    expect(host.seen.ended).toBeNull();
    await host.room.leave();
    await until(() => friend.seen.state?.outcome.p1, 'the surrender of who left');
    expect(friend.seen.gone).toEqual(['p1']);
    expect(friend.seen.ended).toBeNull();
    await friend.room.leave();
  }, 1_500_000);

  it('stops the match when the games differ, naming the tick', async () => {
    MatchRoom.tickMs = 2;
    // From tick 120 on this client has one stick of wood more.
    const tamper = (state: GameState): GameState => {
      const stock = state.stocks.p2;
      return state.tick === 120 && stock
        ? { ...state, stocks: { ...state.stocks, p2: { ...stock, wood: stock.wood + 1 } } }
        : state;
    };
    const { host, friend } = await start({}, { tamper });
    await until(() => host.seen.ended && friend.seen.ended, 'the end');
    expect(host.seen.desync).toBe(150);
    expect(host.seen.ended?.reason).toBe('desync');
    await host.room.leave();
    await friend.room.leave();
  }, 60_000);

  it('pauses for either player and goes on', async () => {
    MatchRoom.tickMs = 2;
    const { host, friend } = await start();
    friend.send('pause', { paused: true });
    await until(() => host.seen.hold?.kind === 'paused', 'the pause');
    const stopped = host.seen.state?.tick ?? 0;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect((host.seen.state?.tick ?? 0) - stopped).toBeLessThan(2);
    host.send('pause', { paused: false });
    await until(() => (host.seen.state?.tick ?? 0) > stopped + 20, 'ticks again');
    await host.room.leave();
    await friend.room.leave();
  }, 60_000);

  it('waits for a broken connection and brings it up to date', async () => {
    MatchRoom.tickMs = 5;
    const { host, friend } = await start();
    await until(() => (friend.seen.state?.tick ?? 0) > 60, 'the match to run');
    friend.drop();
    await until(() => host.seen.hold?.kind === 'dropped', 'the host to wait');
    await until(() => !host.seen.hold, 'the friend to come back');
    const back = host.seen.state?.tick ?? 0;
    await until(() => (friend.seen.state?.tick ?? 0) > back + 200, 'both to go on');
    await until(() => (host.seen.state?.tick ?? 0) > back + 200, 'the host too');
    compare(host, friend, back + 200);
    expect(host.seen.ended).toBeNull();
    await host.room.leave();
    await friend.room.leave();
  }, 60_000);

  /** Three people, each on their own side. */
  async function three() {
    const clients = [headlessClient(URL), headlessClient(URL), headlessClient(URL)] as const;
    const [host, second, third] = clients;
    await host.host();
    host.lobby({ type: 'slot', slot: 2, kind: 'open' });
    await until(() => host.seen.lobby?.slots[2]?.kind === 'open', 'a third seat');
    await second.join(host.code);
    await third.join(host.code);
    second.lobby({ type: 'me', ready: true });
    third.lobby({ type: 'me', ready: true });
    await until(
      () => host.seen.lobby?.slots.filter((s) => s.kind === 'human' && s.ready).length === 2,
      'ready',
    );
    host.lobby({ type: 'start' });
    await until(() => clients.every((c) => c.seen.going), 'all loaded');
    return clients;
  }

  const reached = (client: HeadlessClient) => client.seen.state?.tick ?? 0;

  it('goes on for the others when one of three leaves, until one side is left', async () => {
    MatchRoom.tickMs = 2;
    const [host, second, third] = await three();
    await until(() => reached(third) > 60, 'the match to run');
    await third.room.leave();
    await until(() => host.seen.state?.outcome.p3, 'the surrender');
    const left = reached(host);
    await until(() => reached(host) > left + 200 && reached(second) > left + 200, 'both to go on');
    compare(host, second, left + 200);
    expect(host.seen.state?.outcome.p3).toMatchObject({ result: 'lost', by: 'surrender' });
    expect(host.seen.state?.outcome.p1).toBeUndefined();
    expect(host.seen.ended).toBeNull();
    expect(host.seen.desync).toBeNull();

    second.command({ type: 'surrender' });
    await until(() => host.seen.state?.outcome.p1, 'the win');
    expect(host.seen.state?.outcome.p1?.result).toBe('won');
    await host.room.leave();
    await second.room.leave();
  }, 60_000);

  it('gives up for a player who drops and never comes back', async () => {
    MatchRoom.tickMs = 2;
    MatchRoom.reconnectSeconds = 1;
    try {
      const [host, second, third] = await three();
      await until(() => reached(third) > 60, 'the match to run');
      third.vanish();
      await until(() => host.seen.hold?.kind === 'dropped', 'the others to wait');
      await until(() => host.seen.state?.outcome.p3, 'the surrender');
      const left = reached(host);
      await until(() => reached(second) > left + 100, 'the match to go on');
      expect(host.seen.gone).toEqual(['p3']);
      expect(host.seen.hold).toBeNull();
      expect(host.seen.ended).toBeNull();
      await host.room.leave();
      await second.room.leave();
    } finally {
      MatchRoom.reconnectSeconds = 120;
    }
  }, 60_000);

  it('refuses another build and a wrong code', async () => {
    const host = headlessClient(URL);
    await host.host();
    const friend = headlessClient(URL);
    await expect(friend.join(host.code, { ...VERSIONS, build: 'old' })).rejects.toThrow(/version/);
    await expect(friend.join('NOPE2')).rejects.toThrow();
    await host.room.leave();
  }, 30_000);

  it('answers the health check', async () => {
    const response = await fetch(`http://localhost:${PORT}/health`);
    expect(await response.json()).toEqual({ ok: true });
  });
});
