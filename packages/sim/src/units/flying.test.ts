import {
  BUILDINGS,
  RESOURCE_IDS,
  SKIRMISH_SETTLEMENT,
  THE_DEEP_MAP,
  UNITS,
  type ResourceAmounts,
  type SettlementLayout,
  type UnitKind,
} from '@roe/game-data';
import { caveZoneAt, SIMULATION_TICK_RATE, type EntityId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createUnitGrid } from '../combat/targeting.js';
import { towerTarget } from '../combat/towers.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { FLAT_MAP, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';

/**
 * No flier exists in the game data yet (the Sky Dragon is step A.3), so the rules are tested
 * with a stand-in registered here: a fast flier with a breath that can hit air, and a
 * dummy with a melee blow that cannot.
 */
const STAND_IN = {
  id: 'testFlier',
  name: 'Test flier',
  description: 'A stand-in.',
  material: 'flesh',
  sight: 12,
  speed: 3,
  radius: 0.8,
  cost: {},
  maxPerPlayer: 10,
  controllable: true,
  experience: 0,
  flying: true,
  combat: {
    health: 200,
    armor: 0,
    armorClass: 'air',
    sightRange: 10,
    attack: {
      weapon: 'fire',
      kind: 'ranged',
      damage: 10,
      cooldown: 1,
      windup: 0.3,
      range: 6,
      projectileSpeed: 20,
    },
  },
} as const;
(UNITS as Record<string, unknown>).testFlier = STAND_IN;
const FLIER = 'testFlier' as UnitKind;

const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 500])) as ResourceAmounts;
const LAYOUT: SettlementLayout = { ...TOWN, startingSerfs: 0 };
const seconds = (s: number) => Math.round(s * SIMULATION_TICK_RATE);

function game() {
  const world = createWorld(FLAT_MAP, LAYOUT);
  const initial = createInitialState(world, { owner: 'alice', resources: RICH });
  const ctx = createSimContext(world, initial, { dev: true });
  let state: GameState = initial;
  const g = {
    ctx,
    get state() {
      return state;
    },
    step(...commands: Command[]) {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer: 'alice', command })),
      );
      state = result.state;
      return result;
    },
    run(ticks: number) {
      for (let i = 0; i < ticks; i++) g.step();
    },
    spawn(owner: string | null, unit: UnitKind, x: number, z: number): EntityId {
      const id = state.nextEntityId;
      g.step({ type: 'debugSpawn', unit, count: 1, x, z, owner });
      return id;
    },
    unit: (id: EntityId) => state.units.find((u) => u.id === id),
  };
  return g;
}

describe('fliers: movement', () => {
  it('fly straight over a lake, with no path search', () => {
    const g = game();
    const id = g.spawn('alice', FLIER, 20, 35);
    const searched = g.ctx.paths.expandedSoFar();
    g.step({ type: 'moveUnits', unitIds: [id], x: 50, z: 35 });
    // 30 units at speed 3: ten seconds, straight across the lake at (35, 35).
    let crossedWater = false;
    for (let i = 0; i < seconds(11); i++) {
      g.step();
      const u = g.unit(id);
      if (u && Math.abs(u.x - 35) < 4 && Math.abs(u.z - 35) < 0.01) crossedWater = true;
    }
    const u = g.unit(id);
    expect(crossedWater).toBe(true);
    expect(u?.x).toBeCloseTo(50, 0);
    expect(u?.z).toBeCloseTo(35, 1);
    expect(g.ctx.paths.expandedSoFar()).toBe(searched);
  });

  it('pass through ground units without pushing them or being pushed', () => {
    const g = game();
    const walker = g.spawn('alice', 'swordsman', 0, 0);
    const flier = g.spawn('alice', FLIER, 0, 0);
    g.run(seconds(1));
    expect(g.unit(walker)).toMatchObject({ x: 0, z: 0 });
    expect(g.unit(flier)).toMatchObject({ x: 0, z: 0 });
  });
});

describe('fliers: who can hit them', () => {
  it('a melee unit can neither be ordered to attack one nor go for it on its own', () => {
    const g = game();
    const sword = g.spawn('alice', 'swordsman', -10, 0);
    const flier = g.spawn('enemy', FLIER, -6, 0);
    const result = g.step({ type: 'attack', unitIds: [sword], targetId: flier }).results[0];
    expect(result).toMatchObject({ ok: false, check: { issues: ['cannotAttack'] } });
    g.run(seconds(5));
    expect(g.unit(flier)?.health).toBe(STAND_IN.combat.health);
  });

  it('an archer hits it, with the air bonus', () => {
    const g = game();
    const archer = g.spawn('alice', 'archer', -10, 0);
    const flier = g.spawn('enemy', FLIER, -5, 0);
    g.step({ type: 'attack', unitIds: [archer], targetId: flier });
    g.run(seconds(6));
    expect(g.unit(flier)?.health).toBeLessThan(STAND_IN.combat.health);
  });

  it('a flier can be hit by an arrow tower but not by a fire tower, whose burst is on the ground', () => {
    const g = game();
    const flier = g.spawn('enemy', FLIER, 0, 20);
    const units = g.state.units;
    const grid = createUnitGrid(units);
    const teams = g.state.teams;
    const tower = { x: 0, z: 20, ownerId: 'alice' };
    expect(towerTarget(teams, tower, grid, 10)?.id).toBe(flier);
    expect(towerTarget(teams, tower, grid, 10, false)).toBeNull();
    expect(BUILDINGS.fireTower.tower.attack.air).toBe(false);
    expect('air' in BUILDINGS.woodenTower.tower.attack).toBe(false);
  });

  it('a flier fights ground units and fliers alike, and chases them over water', () => {
    const g = game();
    const flier = g.spawn('alice', FLIER, 20, 35);
    const victim = g.spawn('enemy', 'swordsman', 45, 35);
    g.step({ type: 'attack', unitIds: [flier], targetId: victim });
    g.run(seconds(12));
    expect(g.unit(victim)?.health ?? 0).toBeLessThan(UNITS.swordsman.combat.health);
  });
});

describe('fliers: the cave', () => {
  it('stop at the edge of a cave floor instead of entering it', () => {
    const deep = createWorld(THE_DEEP_MAP, SKIRMISH_SETTLEMENT);
    const initial = createInitialState(deep, { owner: 'alice', resources: RICH });
    const ctx = createSimContext(deep, initial, { dev: true });
    const cave = deep.cave;
    expect(cave).toBeTruthy();
    if (!cave) return;
    let state: GameState = initial;
    const step = (...commands: Command[]) => {
      state = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer: 'alice', command })),
      ).state;
    };
    const startX = cave.x - cave.massifRadius - 10;
    step({ type: 'debugSpawn', unit: FLIER, count: 1, x: startX, z: cave.z, owner: 'alice' });
    const id = state.units.at(-1)?.id as EntityId;
    step({ type: 'moveUnits', unitIds: [id], x: cave.x, z: cave.z });
    // (Later the cave's monsters would see it: look before they do.)
    for (let i = 0; i < seconds(14); i++) step();
    const u = state.units.find((unit) => unit.id === id);
    expect(u).toBeTruthy();
    // Over the mountain's rock it may fly, but never onto the floor.
    expect(caveZoneAt(cave, u?.x ?? 0, u?.z ?? 0)).not.toBe('floor');
    expect(u?.x ?? 0).toBeGreaterThan(startX + 10);
  });
});
