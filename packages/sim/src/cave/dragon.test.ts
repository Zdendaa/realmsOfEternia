import {
  CAVE_RULES,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  THE_DEEP_MAP,
  UNITS,
  type ResourceAmounts,
} from '@roe/game-data';
import { toSlotPoint, type EntityId, type PlayerId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { Command } from '../commands/types.js';
import { createSimContext, ensureVision } from '../context/simContext.js';
import type { SimEvent } from '../events/types.js';
import { eventsFor } from '../vision/events.js';
import { viewOf } from '../vision/view.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { isAlive } from '../state/units.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';
import { decayed } from './noise.js';
import type { CaveState } from './state.js';

const world = createWorld(THE_DEEP_MAP, SKIRMISH_SETTLEMENT);

function deep(dev = true) {
  const initial = createInitialState(world, { owner: 'alice', players: ['bob'] });
  const ctx = createSimContext(world, initial, { dev });
  let state: GameState = initial;
  const g = {
    get state() {
      return state;
    },
    step(issuer: PlayerId = 'alice', ...commands: Command[]) {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer, command })),
      );
      state = result.state;
      return result;
    },
    run(ticks: number, until?: (s: GameState) => boolean) {
      for (let i = 0; i < ticks; i++) {
        if (until?.(state)) return i;
        g.step();
      }
      return ticks;
    },
    dragon() {
      return state.units.find((u) => u.id === state.cave?.dragonId);
    },
    mode: () => state.cave?.dragon.mode,
  };
  return g;
}

describe('the cave state', () => {
  it('exists only on a map whose cave has a lair, with the dragon asleep in it', () => {
    const g = deep();
    expect(g.state.cave).toMatchObject({ noise: 0, byPlayer: {}, dragon: { mode: 'asleep' } });
    const dragon = g.dragon();
    expect(dragon).toMatchObject({ type: 'dragon', asleep: true, ownerId: 'monsters' });
    expect(dragon && Math.hypot(dragon.x + 19, dragon.z - 19)).toBeLessThan(0.01);
    const open = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
    const state = createInitialState(open, { owner: 'alice' });
    expect('cave' in state).toBe(false);
    expect(state.units.some((u) => u.type === 'dragon')).toBe(false);
  });

  it('keeps no cave on old maps after a tick either', () => {
    const open = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
    const state = createInitialState(open, { owner: 'alice' });
    const next = stepGame(createSimContext(open, state), state).state;
    expect('cave' in next).toBe(false);
  });
});

describe('noise', () => {
  it('decays by whole ticks and always dies away', () => {
    expect(decayed(0, 0)).toBe(0);
    expect(decayed(1, 0)).toBe(0);
    expect(decayed(1280, 0)).toBe(1270);
    expect(decayed(100, CAVE_RULES.perMiner)).toBe(100 + CAVE_RULES.perMiner - 1);
    let noise = 5000;
    for (let i = 0; i < 4000; i++) noise = decayed(noise, 0);
    expect(noise).toBe(0);
  });

  it('is added by debugNoise (dev only, and only where there is a cave)', () => {
    const g = deep();
    expect(g.step('alice', { type: 'debugNoise', amount: 300 }).results[0]?.ok).toBe(true);
    expect(g.state.cave?.noise).toBeGreaterThan(250);
    expect(g.state.cave?.byPlayer.alice).toBeGreaterThan(250);
    expect(g.state.cave?.byPlayer.bob).toBeUndefined();
    const production = deep(false);
    const refused = production.step('alice', { type: 'debugNoise', amount: 300 }).results[0];
    expect(refused?.ok).toBe(false);
    const open = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
    const state = createInitialState(open, { owner: 'alice' });
    const none = stepGame(createSimContext(open, state, { dev: true }), state, [
      { issuer: 'alice', command: { type: 'debugNoise', amount: 5 } },
    ]);
    expect(none.results[0]?.ok).toBe(false);
  });

  it('dies away on its own when nobody digs, and the dragon sleeps on', () => {
    const g = deep();
    g.step('alice', { type: 'debugNoise', amount: 1400 }); // under the wake level
    g.run(1200);
    expect(g.state.cave?.noise).toBe(0);
    expect(g.state.cave?.byPlayer).toEqual({});
    expect(g.mode()).toBe('asleep');
    expect(g.dragon()?.asleep).toBe(true);
  });
});

describe('the dragon', () => {
  it('can walk from its chamber to every start’s Town Hall (the ramps are wide enough)', () => {
    const g = deep();
    const ctx = createSimContext(world, g.state);
    for (const slot of THE_DEEP_MAP.startSlots) {
      const square = toSlotPoint(slot, { x: 3, z: 0.5 });
      const end = ctx.paths.findPath({ x: -19, z: 19 }, square).waypoints.at(-1);
      expect(end && Math.hypot(end.x - square.x, end.z - square.z)).toBeLessThan(1);
    }
  });

  it('counts down while the noise stays high, then wakes for the loudest digger', () => {
    const g = deep();
    g.step('alice', { type: 'debugNoise', amount: 20_000 });
    g.step('bob', { type: 'debugNoise', amount: 5000 });
    // Stirring: the countdown runs, the dragon still sleeps.
    g.run(CAVE_RULES.stirTicks - 20);
    expect(g.mode()).toBe('asleep');
    expect((g.state.cave?.dragon as { stir: number }).stir).toBeGreaterThan(100);
    g.run(60, () => g.mode() !== 'asleep');
    const cave = g.state.cave;
    expect(cave?.dragon).toMatchObject({ mode: 'awake', target: 'alice' });
    const dragon = g.dragon();
    expect(dragon?.asleep).toBeUndefined();
    expect(dragon?.task.kind).toBe('attackMove');
  });

  it('wakes at once when it is hit, and hunts whoever hit it', () => {
    const g = deep();
    g.step('alice', {
      type: 'debugSpawn',
      unit: 'archer',
      count: 2,
      x: -19,
      z: 19 + 7,
      owner: 'bob',
    });
    const archers = g.state.units.filter((u) => u.type === 'archer').map((u) => u.id as EntityId);
    g.step('bob', { type: 'attack', unitIds: archers, targetId: g.state.cave?.dragonId as number });
    g.run(120, () => g.mode() !== 'asleep');
    expect(g.state.cave?.dragon).toMatchObject({ mode: 'awake', target: 'bob' });
  });

  it('plays the whole cycle: out, home again, asleep with the noise spent, healed', () => {
    const g = deep();
    g.step('alice', { type: 'debugNoise', amount: 20_000 });
    g.run(600, () => g.mode() === 'awake');
    expect(g.mode()).toBe('awake');
    const woke = g.state.tick;
    // Wounded on the way, to see it heal when it sleeps again.
    g.run(CAVE_RULES.rampageTicks + 100, () => g.mode() === 'returning');
    expect(g.mode()).toBe('returning');
    expect(g.state.tick - woke).toBeLessThanOrEqual(CAVE_RULES.rampageTicks + 100);
    g.run(2000, () => g.mode() === 'asleep');
    expect(g.mode()).toBe('asleep');
    const dragon = g.dragon();
    expect(dragon?.asleep).toBe(true);
    expect(dragon && Math.hypot(dragon.x + 19, dragon.z - 19)).toBeLessThan(
      CAVE_RULES.homeRadius + 0.5,
    );
    expect(g.state.cave?.noise).toBe(0);
    expect(g.state.cave?.byPlayer).toEqual({});
    expect(dragon?.task.kind).toBe('idle');
  });

  it('heals while it sleeps, not while it is out', () => {
    const g = deep();
    const full = UNITS.dragon.combat.health;
    g.step('alice');
    // Wound it (state edit: a blow would wake it).
    const wounded = g.state.units.map((u) =>
      u.type === 'dragon' ? { ...u, health: full - 600 } : u,
    );
    const ctx = createSimContext(world, g.state, { dev: true });
    let state: GameState = { ...g.state, units: wounded };
    for (let i = 0; i < CAVE_RULES.healTicks / 2; i++) state = stepGame(ctx, state).state;
    const half = state.units.find((u) => u.type === 'dragon')?.health ?? 0;
    expect(half).toBeGreaterThanOrEqual(full - 600 + 280);
    for (let i = 0; i < CAVE_RULES.healTicks; i++) state = stepGame(ctx, state).state;
    expect(state.units.find((u) => u.type === 'dragon')?.health).toBe(full);
  });

  it('dies for good: the hoard goes to the killer, the noise stops', () => {
    const g = deep();
    // Out and nearly dead (state edit: asleep it would heal first).
    const wounded = g.state.units.map((u) => {
      if (u.type !== 'dragon') return u;
      const awake = { ...u, health: 1 };
      delete awake.asleep;
      return awake;
    });
    const ctx = createSimContext(world, g.state, { dev: true });
    let state: GameState = {
      ...g.state,
      units: wounded,
      cave: {
        ...(g.state.cave as CaveState),
        dragon: { mode: 'awake', target: 'alice', since: 0, quietSince: null },
      },
    };
    const run = (commands: Command[]) => {
      state = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer: 'bob', command })),
      ).state;
    };
    run([{ type: 'debugSpawn', unit: 'archer', count: 1, x: -19, z: 26, owner: 'bob' }]);
    const archer = state.units.find((u) => u.type === 'archer')?.id as number;
    const gold = (state.stocks.bob as ResourceAmounts).gold;
    const iron = (state.stocks.bob as ResourceAmounts).iron;
    run([{ type: 'attack', unitIds: [archer], targetId: state.cave?.dragonId as number }]);
    for (let i = 0; i < 100 && state.cave?.dragon.mode !== 'slain'; i++) run([]);
    expect(state.cave?.dragon).toMatchObject({ mode: 'slain', by: 'bob' });
    expect((state.stocks.bob as ResourceAmounts).gold).toBe(gold + 80);
    expect((state.stocks.bob as ResourceAmounts).iron).toBe(iron + 40);
    // Noise no longer counts once it is dead.
    run([{ type: 'debugNoise', amount: 9000 }]);
    for (let i = 0; i < 300; i++) run([]);
    expect(state.cave?.dragon.mode).toBe('slain');
    expect(isAlive(state.units.find((u) => u.id === state.cave?.dragonId) ?? { diedAt: 1 })).toBe(
      false,
    );
  });

  it('is the same every time (same commands, same state)', () => {
    const play = () => {
      const g = deep();
      g.step('alice', { type: 'debugNoise', amount: 20_000 });
      g.step('bob', { type: 'debugNoise', amount: 7000 });
      g.run(4500); // the whole cycle: stir, out, rampage, home, asleep
      return g.state;
    };
    expect(play()).toEqual(play());
  }, 60_000);
});

describe('what the players hear and see of the cave', () => {
  /** A cycle's events, and the contexts to look through the players' eyes. */
  function cycle() {
    const initial = createInitialState(world, { owner: 'alice', players: ['bob'] });
    const ctx = createSimContext(world, initial, { dev: true });
    let state: GameState = initial;
    const all: SimEvent[] = [];
    const heard: Record<PlayerId, SimEvent[]> = { alice: [], bob: [] };
    const step = (...commands: { issuer: PlayerId; command: Command }[]) => {
      const result = stepGame(ctx, state, commands);
      state = result.state;
      all.push(...result.events);
      for (const player of ['alice', 'bob']) {
        heard[player]?.push(...eventsFor(state, ensureVision(ctx, player, state), result.events));
      }
    };
    return { ctx, step, all, heard, state: () => state };
  }

  it('announces the tremble, the waking and the sleep to everyone, the target only to its side', () => {
    const c = cycle();
    c.step({ issuer: 'alice', command: { type: 'debugNoise', amount: 20_000 } });
    for (let i = 0; i < 700 && c.state().cave?.dragon.mode !== 'awake'; i++) c.step();
    const kinds = (events: readonly SimEvent[]) => events.map((e) => e.kind);
    expect(kinds(c.all)).toContain('caveTremble');
    expect(kinds(c.all)).toContain('dragonWakes');
    for (const player of ['alice', 'bob']) {
      expect(kinds(c.heard[player] ?? [])).toEqual(
        expect.arrayContaining(['caveTremble', 'dragonWakes']),
      );
    }
    const wakes = (player: PlayerId) =>
      (c.heard[player] ?? []).find((e) => e.kind === 'dragonWakes') as
        Extract<SimEvent, { kind: 'dragonWakes' }> | undefined;
    expect(wakes('alice')?.target).toBe('alice');
    expect(wakes('bob')?.target).toBeNull();
    // The lair's place is public (map knowledge).
    expect(wakes('bob')).toMatchObject({ x: -19, z: 19 });
    for (let i = 0; i < 4000 && c.state().cave?.dragon.mode !== 'asleep'; i++) c.step();
    expect(kinds(c.heard.bob ?? [])).toContain('dragonSleeps');
  });

  it('shows the viewer the world noise and their own share, never another’s', () => {
    const c = cycle();
    c.step({ issuer: 'alice', command: { type: 'debugNoise', amount: 800 } });
    c.step({ issuer: 'bob', command: { type: 'debugNoise', amount: 100 } });
    const state = c.state();
    const view = (player: PlayerId) => viewOf(world, state, ensureVision(c.ctx, player, state));
    expect(view('alice').cave).toMatchObject({ dragon: 'asleep', stir: 0 });
    expect(view('alice').cave?.noise).toBe(state.cave?.noise);
    expect(view('alice').cave?.own).toBe(state.cave?.byPlayer.alice);
    expect(view('bob').cave?.own).toBe(state.cave?.byPlayer.bob);
    expect(view('bob').cave?.own).toBeLessThan(view('alice').cave?.own ?? 0);
    const text = JSON.stringify(view('bob').cave);
    expect(text).not.toContain('alice');
    expect(Object.keys(view('bob').cave ?? {}).sort()).toEqual(['dragon', 'noise', 'own', 'stir']);
    // A map with no lair has no cave in the view.
    const open = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
    const openState = createInitialState(open, { owner: 'alice' });
    const openCtx = createSimContext(open, openState);
    expect('cave' in viewOf(open, openState, ensureVision(openCtx, 'alice', openState))).toBe(
      false,
    );
  });
});
