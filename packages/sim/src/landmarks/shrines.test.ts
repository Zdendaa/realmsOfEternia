import {
  SHRINE_RULES,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  STARTING_RESOURCES,
  type UnitKind,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type PlayerId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { Teams } from '../combat/hostility.js';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { Hits } from '../combat/damage.js';
import { collectEvents } from '../events/collect.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import { createInitialState } from '../state/gameState.js';
import { createUnit, type UnitInstance } from '../state/units.js';
import { createWorld } from '../world/createWorld.js';
import { CAPTURE_TICKS, initialShrines, updateShrines, type Shrines } from './shrines.js';

const SHRINE: BuildingInstance = {
  id: 1,
  type: 'shrine',
  x: 0,
  z: 0,
  rotation: 0,
  ownerId: null,
  status: 'complete',
};
const NO_TEAMS: Teams = {};
const stocks = { alice: STARTING_RESOURCES, bob: STARTING_RESOURCES };

let nextId = 100;
const unit = (type: UnitKind, owner: PlayerId | null, x = 2, z = 0) =>
  createUnit(nextId++, type, owner, { x, z });

/** Runs `ticks` ticks from tick 1 (so no gold or blessing is due before the bar moves). */
function run(units: UnitInstance[], ticks: number, shrines: Shrines, teams = NO_TEAMS) {
  let current = { shrines, stocks: stocks as GameState['stocks'] };
  for (let tick = 1; tick <= ticks; tick++) {
    current = updateShrines(teams, tick, [SHRINE], units, current.shrines, current.stocks, {});
  }
  return current;
}
const fresh = () => initialShrines([SHRINE]);

describe('shrine capture', () => {
  it('belongs to a side whose fighters stand there alone for the whole bar', () => {
    const units = [unit('swordsman', 'alice')];
    expect(run(units, CAPTURE_TICKS - 1, fresh()).shrines[1]?.owner).toBeNull();
    const taken = run(units, CAPTURE_TICKS, fresh()).shrines[1];
    expect(taken).toEqual({
      owner: 'alice',
      claimant: null,
      progress: CAPTURE_TICKS,
      takenAt: CAPTURE_TICKS,
    });
  });

  it('is not taken by serfs, nor by anyone out of reach', () => {
    const far = SHRINE_RULES.captureRadius + 1;
    const units = [unit('serf', 'alice'), unit('swordsman', 'alice', far, 0)];
    expect(run(units, CAPTURE_TICKS, fresh()).shrines).toEqual(fresh());
  });

  it('stands still while two sides, or monsters, are there', () => {
    const half = run([unit('swordsman', 'alice')], CAPTURE_TICKS / 2, fresh()).shrines;
    const contested = [unit('swordsman', 'alice'), unit('archer', 'bob', -2, 0)];
    expect(run(contested, CAPTURE_TICKS, half).shrines).toEqual(half);
    const guarded = [unit('swordsman', 'alice'), unit('skeletonWarrior', MONSTER_PLAYER)];
    expect(run(guarded, CAPTURE_TICKS, half).shrines).toEqual(half);
  });

  it('counts allies as one side, led by the player with the most units there', () => {
    const teams: Teams = { alice: 1, bob: 1 };
    const units = [unit('swordsman', 'alice'), unit('archer', 'bob'), unit('archer', 'bob')];
    expect(run(units, CAPTURE_TICKS, fresh(), teams).shrines[1]?.owner).toBe('bob');
  });

  it('is drained by another side before that side can fill it', () => {
    const held = run([unit('swordsman', 'alice')], CAPTURE_TICKS, fresh()).shrines;
    const bob = [unit('swordsman', 'bob')];
    const drained = run(bob, CAPTURE_TICKS, held).shrines[1];
    expect(drained).toMatchObject({ owner: null, claimant: 'bob', progress: 0 });
    expect(run(bob, 2 * CAPTURE_TICKS, held).shrines[1]?.owner).toBe('bob');
    // The holder coming back alone fills its bar again.
    const halfDrained = run(bob, CAPTURE_TICKS / 2, held).shrines;
    const refilled = run([unit('swordsman', 'alice')], CAPTURE_TICKS, halfDrained).shrines[1];
    expect(refilled).toMatchObject({ owner: 'alice', progress: CAPTURE_TICKS });
  });

  it('keeps someone else’s half-filled bar until it is drained', () => {
    const half = run([unit('swordsman', 'alice')], CAPTURE_TICKS / 2, fresh()).shrines;
    const bob = [unit('swordsman', 'bob')];
    expect(run(bob, CAPTURE_TICKS / 2, half).shrines[1]).toMatchObject({
      claimant: 'bob',
      progress: 0,
    });
    expect(run(bob, CAPTURE_TICKS / 2 + CAPTURE_TICKS, half).shrines[1]?.owner).toBe('bob');
  });
});

describe('shrines and defeated players', () => {
  const held: Shrines = {
    1: { owner: 'alice', claimant: null, progress: CAPTURE_TICKS, takenAt: 5 },
  };
  const lost = { alice: { result: 'lost' } };
  const step = (units: UnitInstance[], shrines: Shrines, tick = 7) =>
    updateShrines(NO_TEAMS, tick, [SHRINE], units, shrines, stocks, {}, lost);

  it('lets go of a shrine whose holder has lost, keeping when it was last taken', () => {
    expect(step([], held).shrines[1]).toEqual({
      owner: null,
      claimant: null,
      progress: 0,
      takenAt: 5,
    });
  });

  it('pays a defeated holder nothing', () => {
    const goldTick = SHRINE_RULES.goldSeconds * SIMULATION_TICK_RATE;
    expect(step([], held, goldTick).stocks).toBe(stocks);
  });

  it('drops a defeated claimant’s half-filled bar', () => {
    const filling: Shrines = { 1: { owner: null, claimant: 'alice', progress: 50, takenAt: null } };
    expect(step([], filling).shrines[1]).toEqual({
      owner: null,
      claimant: null,
      progress: 0,
      takenAt: null,
    });
  });

  it('is not held up by a defeated player’s soldiers standing there', () => {
    const leftovers = unit('swordsman', 'alice');
    const taker = unit('swordsman', 'bob');
    let state: Shrines = fresh();
    for (let tick = 1; tick <= CAPTURE_TICKS; tick++) {
      state = updateShrines(
        NO_TEAMS,
        tick,
        [SHRINE],
        [leftovers, taker],
        state,
        stocks,
        {},
        lost,
      ).shrines;
    }
    expect(state[1]?.owner).toBe('bob');
  });
});

describe('shrine blessings', () => {
  const held: Shrines = {
    1: { owner: 'alice', claimant: null, progress: CAPTURE_TICKS, takenAt: 0 },
  };
  const step = (tick: number, units: UnitInstance[]) =>
    updateShrines(NO_TEAMS, tick, [SHRINE], units, held, stocks, {});

  it('pays its holder gold', () => {
    const goldTick = SHRINE_RULES.goldSeconds * SIMULATION_TICK_RATE;
    expect(step(goldTick, []).stocks.alice?.gold).toBe(STARTING_RESOURCES.gold + SHRINE_RULES.gold);
    expect(step(goldTick + 1, []).stocks).toBe(stocks);
    expect(step(goldTick, []).stocks.bob).toBe(stocks.bob);
  });

  it('heals the holder’s units and teaches its heroes nearby, no one else’s', () => {
    const auraTick = SHRINE_RULES.auraSeconds * SIMULATION_TICK_RATE;
    const near = SHRINE_RULES.auraRadius - 1;
    const hurt = (u: UnitInstance) => ({ ...u, health: u.health - 20 });
    const own = hurt(unit('swordsman', 'alice', near, 0));
    const hero = unit('commander', 'alice', 0, near);
    const far = hurt(unit('swordsman', 'alice', SHRINE_RULES.auraRadius + 1, 0));
    const foe = hurt(unit('swordsman', 'bob', 3, 0));
    const units = [own, hero, far, foe];
    const before = units.map((u) => u.health);
    step(auraTick, units);
    const heal = SHRINE_RULES.healPerSecond * SHRINE_RULES.auraSeconds;
    expect(own.health).toBe((before[0] as number) + heal);
    expect(far.health).toBe(before[2]);
    expect(foe.health).toBe(before[3]);
    expect(hero.hero?.experience).toBe(SHRINE_RULES.experiencePerSecond * SHRINE_RULES.auraSeconds);
  });
});

describe('the Shrine of Eternia on Four Corners', () => {
  const world = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
  const state = createInitialState(world, { players: ['p1', 'p2', 'p3'], owner: 'p0' });

  it('stands in the middle, owned by no one, as far from every start', () => {
    const shrine = state.buildings.find((b) => b.type === 'shrine');
    expect(shrine).toMatchObject({ x: 0, z: 0, ownerId: null, status: 'complete' });
    expect(state.shrines).toEqual({ [shrine?.id as number]: initialShrines([SHRINE])[1] });
    const halls = state.buildings.filter((b) => b.type === 'townHall');
    const distances = halls.map((h) => Math.hypot(h.x, h.z).toFixed(6));
    expect(halls).toHaveLength(4);
    expect(new Set(distances).size).toBe(1);
  });

  it('is guarded by a camp standing around it, inside its capture radius', () => {
    const guards = state.units.filter((u) => u.ownerId === MONSTER_PLAYER);
    const middle = guards.filter((u) => Math.hypot(u.x, u.z) < 20);
    expect(middle).toHaveLength(24);
    for (const guard of middle) {
      const reach = Math.hypot(guard.x, guard.z);
      expect(reach).toBeGreaterThan(4);
      expect(reach).toBeLessThan(SHRINE_RULES.captureRadius);
    }
  });

  it('announces a change of holder to everyone', () => {
    const shrine = state.buildings.find((b) => b.type === 'shrine') as BuildingInstance;
    const after: GameState = {
      ...state,
      shrines: {
        [shrine.id]: { owner: 'p1', claimant: null, progress: CAPTURE_TICKS, takenAt: 5 },
      },
    };
    const events = collectEvents(world, {
      before: state,
      commanded: state,
      after,
      units: [...after.units],
      hits: new Hits(),
      deaths: [],
      released: [],
      landed: [],
      trained: [],
      researched: [],
    }).filter((e) => e.kind === 'shrineTaken');
    expect(events).toEqual([
      {
        kind: 'shrineTaken',
        buildingId: shrine.id,
        buildingType: 'shrine',
        ownerId: 'p1',
        previous: null,
        x: 0,
        z: 0,
      },
    ]);
  });
});
