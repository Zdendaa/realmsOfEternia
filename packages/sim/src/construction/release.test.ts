/**
 * Builders are let go when their site is gone, one way or another: finished, cancelled
 * or destroyed. None stays at work or stops taking orders. Each game also runs a second
 * copy that only executes ticks, as the other machine of a network match does: commands
 * are validated on the issuer's machine alone, which must not change anything.
 */
import { SIMULATION_TICK_RATE, type EntityId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { validateCommand } from '../commands/applyCommand.js';
import type { Command, DebugSpawnCommand } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { hashState } from '../save/hash.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { FLAT_MAP, place, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';

const world = createWorld(FLAT_MAP, TOWN);
const LIMIT = 400 * SIMULATION_TICK_RATE;

function game() {
  const initial = createInitialState(world, { owner: 'alice' });
  const ctx = createSimContext(world, initial, { dev: true });
  const other = createSimContext(world, initial, { dev: true });
  let state: GameState = initial;
  let mirror: GameState = initial;
  return {
    get state() {
      return state;
    },
    step(...commands: Command[]) {
      return this.stepAs('alice', ...commands);
    },
    /** One tick with `issuer`'s commands, on both copies. */
    stepAs(issuer: string, ...commands: Command[]) {
      for (const command of commands) validateCommand(ctx, state, issuer, command);
      const issued = commands.map((command) => ({ issuer, command }));
      const result = stepGame(ctx, state, issued);
      state = result.state;
      mirror = stepGame(other, mirror, issued).state;
      expect(hashState(mirror)).toBe(hashState(state));
      return result.results;
    },
  };
}

type Game = ReturnType<typeof game>;

const serfIds = (s: GameState) => s.units.filter((u) => u.type === 'serf').map((u) => u.id);
const status = (s: GameState, id: EntityId) => s.buildings.find((b) => b.id === id)?.status;

/** A house site with every serf sent to it; returns its id. */
function startHouse(g: Game): EntityId {
  g.step({ ...place('house', 14, 6), builderIds: serfIds(g.state) });
  return g.state.buildings.at(-1)?.id as EntityId;
}

function runUntil(g: Game, done: (s: GameState) => boolean): number {
  let ticks = 0;
  while (!done(g.state) && ticks < LIMIT) {
    g.step();
    ticks++;
  }
  expect(done(g.state)).toBe(true);
  return ticks;
}

/** Every serf is out of the site's work, and takes a move order. */
function expectReleased(g: Game, siteId: EntityId) {
  for (const unit of g.state.units.filter((u) => u.type === 'serf')) {
    expect(unit.task).not.toMatchObject({ siteId });
    expect(unit.activity).not.toBe('working');
  }
  const unitIds = serfIds(g.state);
  const [result] = g.step({ type: 'moveUnits', unitIds, x: 0, z: 14 });
  expect(result?.ok).toBe(true);
  for (const unit of g.state.units.filter((u) => u.type === 'serf')) {
    expect(unit.task.kind).toBe('move');
  }
}

describe('builders are released', () => {
  it('when the site is finished', () => {
    const g = game();
    const site = startHouse(g);
    runUntil(g, (s) => status(s, site) === 'complete');
    // The site finishes after the serfs' turn in its tick: they are let go on the next.
    g.step();
    expectReleased(g, site);
  });

  it('when an order arrives on the very tick the site finishes', () => {
    const first = game();
    const total = runUntil(
      first,
      (
        (id) => (s: GameState) =>
          status(s, id) === 'complete'
      )(startHouse(first)),
    );
    for (const type of ['moveUnits', 'stop', 'assignBuilders'] as const) {
      const g = game();
      const site = startHouse(g);
      for (let i = 0; i < total - 1; i++) g.step();
      expect(status(g.state, site)).toBe('construction');
      const unitIds = serfIds(g.state);
      g.step(
        type === 'moveUnits'
          ? { type, unitIds, x: 0, z: 14 }
          : type === 'stop'
            ? { type, unitIds }
            : { type, unitIds, siteId: site },
      );
      for (let i = 0; i < 2; i++) g.step();
      if (status(g.state, site) !== 'complete') runUntil(g, (s) => status(s, site) === 'complete');
      g.step();
      expectReleased(g, site);
    }
  });

  it('when the site is cancelled', () => {
    const g = game();
    const site = startHouse(g);
    for (let i = 0; i < 100; i++) g.step();
    g.step({ type: 'demolish', buildingId: site });
    g.step();
    expectReleased(g, site);
  });

  it('when the site is destroyed by an enemy', () => {
    const g = game();
    const site = startHouse(g);
    const raid: DebugSpawnCommand = {
      type: 'debugSpawn',
      unit: 'spearman',
      count: 12,
      x: 14,
      z: 14,
      owner: 'bob',
    };
    g.step(raid);
    const unitIds = g.state.units.filter((u) => u.ownerId === 'bob').map((u) => u.id);
    // Only the site is attacked, by its owner's enemy.
    const [attack] = g.stepAs('bob', { type: 'attack', unitIds, targetId: site });
    expect(attack?.ok).toBe(true);
    runUntil(g, (s) => status(s, site) === undefined);
    g.step();
    for (const unit of g.state.units.filter((u) => u.type === 'serf' && u.diedAt === null)) {
      expect(unit.task).not.toMatchObject({ siteId: site });
      expect(unit.activity).not.toBe('working');
    }
  });
});
