import { PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT } from '@roe/game-data';
import { createRng, footprintsOverlap, sampleFootprint, distanceToFootprint } from '@roe/shared';
import type { PlacedFootprint } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { createInitialState } from '../state/gameState.js';
import { createUnit, type UnitInstance } from '../state/units.js';
import { createWorld } from '../world/createWorld.js';
import { MOVEMENT_RULES, planPaths } from './movement.js';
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
    expect(ctx.paths.expandedSoFar() - before).toBeLessThan(
      MOVEMENT_RULES.expansionsPerTick + 30_000,
    );
    // The oldest requests first.
    expect(units.slice(0, first).every((u) => u.movement?.waypoints || !u.movement)).toBe(true);
    for (let tick = 0; tick < units.length && planned() < units.length; tick++) {
      planPaths(ctx, units);
    }
    expect(planned()).toBe(units.length);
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
