import { PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT } from '@roe/game-data';
import { createRng, footprintsOverlap, sampleFootprint, distanceToFootprint } from '@roe/shared';
import type { PlacedFootprint } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { createUnit, type UnitInstance } from '../state/units.js';
import { createWorld } from '../world/createWorld.js';
import { stepGame } from '../tick/stepGame.js';
import { MOVEMENT_RULES, pathDebtAfter, planPaths } from './movement.js';
import { moveTo } from './orders.js';

describe('the work budget of path planning', () => {
  it('spreads many long ways over several ticks, in order, and finishes them all', () => {
    const world = createWorld(PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT);
    const ctx = createSimContext(world, createInitialState(world));
    const units: UnitInstance[] = Array.from({ length: 24 }, (_, i) => ({
      ...createUnit(1000 + i, 'swordsman', 'a', { x: -100 + i, z: -100 }),
      movement: moveTo({ x: 100 - i, z: 100 }),
    }));
    const planned = () => units.filter((u) => u.movement?.waypoints || !u.movement).length;
    const before = ctx.paths.expandedSoFar();
    planPaths(ctx, units);
    const first = planned();
    expect(first).toBeGreaterThanOrEqual(1);
    expect(first).toBeLessThan(units.length);
    // A tick stops within one search of its budget (a search expands 30 000 cells at most).
    expect(ctx.paths.expandedSoFar() - before).toBeLessThan(MOVEMENT_RULES.cellsPerTick + 30_000);
    // The oldest requests first.
    expect(units.slice(0, first).every((u) => u.movement?.waypoints || !u.movement)).toBe(true);
    for (let tick = 0; tick < units.length && planned() < units.length; tick++) {
      planPaths(ctx, units);
    }
    expect(planned()).toBe(units.length);
  });
});

describe('the path-search debt', () => {
  it('carries the overshoot of a tick over and pays it off by the allowance per tick', () => {
    const allowance = MOVEMENT_RULES.cellsPerTick;
    expect(pathDebtAfter(0, allowance / 2)).toBe(0);
    expect(pathDebtAfter(0, allowance + 25_000)).toBe(25_000);
    expect(pathDebtAfter(25_000, 0)).toBe(25_000 - allowance);
  });

  it('starts no search while a debt is owed, and then goes on', () => {
    const world = createWorld(PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT);
    const initial = createInitialState(world);
    const ctx = createSimContext(world, initial);
    const id = initial.nextEntityId;
    const unit = {
      ...createUnit(id, 'swordsman', 'a', { x: -100, z: -100 }),
      movement: moveTo({ x: 100, z: 100 }),
    };
    const owed = MOVEMENT_RULES.cellsPerTick * 2;
    let state: GameState = {
      ...initial,
      units: [...initial.units, unit],
      nextEntityId: id + 1,
      pathDebt: owed,
    };
    const routed = () => !!state.units.find((u) => u.id === id)?.movement?.waypoints;
    state = stepGame(ctx, state).state;
    expect(routed()).toBe(false);
    expect(state.pathDebt).toBeLessThan(owed);
    for (let i = 0; i < 4 && !routed(); i++) state = stepGame(ctx, state).state;
    expect(routed()).toBe(true);
  });
});

describe('the quick rejection of far-apart footprints', () => {
  it('never rejects two that overlap', () => {
    const rng = createRng(5);
    const random = (): PlacedFootprint => ({
      x: rng() * 24,
      z: rng() * 24,
      rotation: (Math.floor(rng() * 8) * Math.PI) / 4,
      footprint: { w: 1 + rng() * 9, d: 1 + rng() * 9 },
    });
    let overlapping = 0;
    for (let i = 0; i < 600; i++) {
      const a = random();
      const b = random();
      // A point of one inside the other means they overlap, whatever the shortcut says.
      const inside = sampleFootprint(a, 0.25).some((p) => distanceToFootprint(b, p.x, p.z) === 0);
      if (!inside) continue;
      overlapping++;
      expect(footprintsOverlap(a, b)).toBe(true);
    }
    expect(overlapping).toBeGreaterThan(50);
  });
});
