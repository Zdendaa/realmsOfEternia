import { combatOf, type UnitKind } from '@roe/game-data';
import {
  SIMULATION_TICK_RATE,
  type EntityId,
  type MapDefinition,
  type PlayerId,
  type SeaDefinition,
  type Vec2,
} from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { cellCenter, isWalkable } from '../nav/navGrid.js';
import { HUB_ZONE, NO_ZONE, seaDetour, zoneAt } from '../nav/zones.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { isAlive, type UnitInstance } from '../state/units.js';
import { stepGame } from '../tick/stepGame.js';
import { SEA_MAP, TOWN } from '../test/fixtures.js';
import { createWorld } from '../world/createWorld.js';

/** The test sea with bays narrower than a unit's sight: homes see each other across them. */
const NARROW_BAYS: MapDefinition = {
  ...SEA_MAP,
  id: 'test-narrow-bays',
  water: {
    lakes: [],
    sea: { ...(SEA_MAP.water?.sea as SeaDefinition), bayHalfWidth: 2, shoreNoise: 1 },
  },
};
const world = createWorld(NARROW_BAYS, TOWN);
const seconds = (s: number) => Math.round(s * SIMULATION_TICK_RATE);
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

function battle() {
  const initial = createInitialState(world, { owner: 'alice', players: ['bob'] });
  const ctx = createSimContext(world, initial, { dev: true });
  let state: GameState = initial;
  const game = {
    ctx,
    step(issuer: PlayerId = 'alice', ...commands: Command[]) {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer, command })),
      );
      state = result.state;
      return result.results;
    },
    spawn(owner: PlayerId, unit: UnitKind, at: Vec2): EntityId {
      const id = state.nextEntityId;
      const [result] = game.step(owner, { type: 'debugSpawn', unit, count: 1, x: at.x, z: at.z });
      expect(result?.ok).toBe(true);
      return id;
    },
    run(ticks: number) {
      for (let i = 0; i < ticks; i++) game.step();
    },
    unit(id: EntityId): UnitInstance | undefined {
      return state.units.find((u) => u.id === id);
    },
  };
  return game;
}

/**
 * A spot on one home's shore and one on a neighbour's, `apart` from each other across a
 * bay: on foot, the long way round through both necks and the hub.
 */
function shoresApart(apart: number): { here: Vec2; there: Vec2 } {
  const { ctx } = battle();
  const sea = ctx.sea;
  if (!sea) throw new Error('the map has a sea');
  const open = (p: Vec2) =>
    [-1, 0, 1].every((dx) => [-1, 0, 1].every((dz) => isWalkable(ctx.nav, p.x + dx, p.z + dz)));
  for (let i = 0; i < sea.zones.of.length; i++) {
    if ((sea.zones.of[i] ?? NO_ZONE) <= HUB_ZONE) continue;
    const here = cellCenter(ctx.nav, i);
    if (!open(here)) continue;
    // Look along a circle around it for the other shore.
    for (let step = 0; step < 64; step++) {
      const angle = (step / 64) * 2 * Math.PI;
      const there = { x: here.x + Math.cos(angle) * apart, z: here.z + Math.sin(angle) * apart };
      if (zoneAt(sea, ctx.nav, there) <= HUB_ZONE || !open(there)) continue;
      if (seaDetour(sea, ctx.nav, here, there) > 60) return { here, there };
    }
  }
  throw new Error(`no shores ${apart} apart`);
}

describe('fighting across the sea', () => {
  const near = shoresApart(7);

  it('a swordsman does not set off after an enemy it sees across the water', () => {
    expect(distance(near.here, near.there)).toBeLessThan(combatOf('swordsman').sightRange ?? 0);
    const game = battle();
    const sword = game.spawn('alice', 'swordsman', near.here);
    game.spawn('bob', 'serf', near.there);
    const start = { ...(game.unit(sword) as UnitInstance) };
    game.run(seconds(8));
    const after = game.unit(sword) as UnitInstance;
    expect(distance(after, start)).toBeLessThan(1);
    expect(after.combat?.targetId).toBeNull();
  });

  it('an archer shoots across the water at an enemy in range', () => {
    const game = battle();
    const archer = game.spawn('alice', 'archer', near.here);
    const serf = game.spawn('bob', 'serf', near.there);
    const start = { ...(game.unit(archer) as UnitInstance) };
    game.run(seconds(20));
    const victim = game.unit(serf);
    expect(!victim || !isAlive(victim)).toBe(true);
    expect(distance(game.unit(archer) as UnitInstance, start)).toBeLessThan(1);
  });

  it('an archer does not walk round to an enemy just out of range across the water', () => {
    const far = shoresApart(10.5);
    const archer = combatOf('archer');
    expect(10.5).toBeLessThan(archer.sightRange ?? 0);
    expect(10.5).toBeGreaterThan((archer.attack?.range ?? 0) + 1);
    const game = battle();
    const id = game.spawn('alice', 'archer', far.here);
    game.spawn('bob', 'serf', far.there);
    const start = { ...(game.unit(id) as UnitInstance) };
    game.run(seconds(8));
    const after = game.unit(id) as UnitInstance;
    expect(distance(after, start)).toBeLessThan(1);
    expect(after.combat?.targetId).toBeNull();
  });

  it('a swordsman ordered to attack across the water walks round and gets there', () => {
    const game = battle();
    const sword = game.spawn('alice', 'swordsman', near.here);
    const serf = game.spawn('bob', 'serf', near.there);
    game.step('alice', { type: 'attack', unitIds: [sword], targetId: serf });
    for (let i = 0; i < seconds(90); i++) {
      const victim = game.unit(serf);
      if (!victim || !isAlive(victim)) break;
      game.step();
    }
    const victim = game.unit(serf);
    expect(!victim || !isAlive(victim)).toBe(true);
  });
});
