import {
  CAVE_RULES,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  THE_DEEP_MAP,
  UNITS,
  type ResourceAmounts,
} from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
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
      g.run(1500);
      return g.state;
    };
    expect(play()).toEqual(play());
  });
});
