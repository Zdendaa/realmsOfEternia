import {
  BUILDINGS,
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  type BuildingId,
} from '@roe/game-data';
import { toSlotPoint, startSlotsOf } from '@roe/shared';
import { createWorld } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { decorateWorld } from './decorateWorld';
import {
  copyGroundMask,
  createGroundMask,
  GROUND_LOOK,
  groundDistanceAt,
  pathShape,
  stampShape,
  yardShape,
} from './villageGround';

const building = (id: BuildingId, x: number, z: number) => ({
  definition: BUILDINGS[id],
  footprint: BUILDINGS[id].footprint,
  x,
  z,
  rotation: 0,
});

const straight = (z: number) =>
  pathShape(
    [
      { x: -10, z },
      { x: 0, z },
      { x: 10, z },
    ],
    () => 2,
  );

describe('ground mask', () => {
  it('is positive on a path, negative beside it and clamped far away', () => {
    const mask = createGroundMask(64, 1);
    stampShape(mask, straight(0));
    expect(groundDistanceAt(mask, 3, 0)).toBeGreaterThan(0.7);
    expect(groundDistanceAt(mask, 3, 2)).toBeLessThan(-0.7);
    expect(groundDistanceAt(mask, 3, 20)).toBe(-GROUND_LOOK.maxDistance);
    expect(groundDistanceAt(mask, 500, 0)).toBe(-GROUND_LOOK.maxDistance);
  });

  it('does not grow gravel in the grass between several nearby shapes', () => {
    const mask = createGroundMask(64, 1);
    // Parallel paths 4 apart, stamped many times: the grass strip between stays grass.
    for (let i = 0; i < 6; i++) {
      stampShape(mask, straight(-2));
      stampShape(mask, straight(2));
    }
    expect(groundDistanceAt(mask, 3, 0)).toBeLessThan(-0.5);
  });

  it('reports only the texels a new yard changes, and leaves the original alone', () => {
    const base = createGroundMask(64, 1);
    stampShape(base, straight(0));
    const live = copyGroundMask(base);
    const yard = yardShape(building('house', 20, 20));
    const rect = yard && stampShape(live, yard);
    if (!rect) throw new Error('the yard changed nothing');
    expect((rect.x1 - rect.x0) / GROUND_LOOK.texelsPerUnit).toBeLessThan(12);
    expect(groundDistanceAt(live, 20, 20)).toBeGreaterThan(0);
    expect(groundDistanceAt(base, 20, 20)).toBeLessThan(0);
  });

  it('gives fields no yard', () => {
    expect(yardShape(building('field', 0, 0))).toBeNull();
  });
});

describe.each([
  ['prototype', PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT],
  ['skirmish', SKIRMISH_MAP, SKIRMISH_SETTLEMENT],
] as const)('the %s village ground', (_, map, settlement) => {
  const sim = createWorld(map, settlement);
  const world = decorateWorld(sim, settlement);

  it('names main streets that exist', () => {
    for (const index of settlement.ground.mainPaths) {
      expect(settlement.paths[index]).toBeDefined();
    }
  });

  it('paves the square and every path of every start', () => {
    for (const slot of sim.slots) {
      const middle = toSlotPoint(slot, { x: 4, z: 2 });
      expect(groundDistanceAt(world.ground, middle.x, middle.z)).toBeGreaterThan(1);
    }
    for (const path of sim.paths) {
      for (const p of path) {
        expect(groundDistanceAt(world.ground, p.x, p.z)).toBeGreaterThan(0);
      }
    }
    expect(sim.slots.length).toBe(startSlotsOf(map).length);
  });

  it('leaves the simulation world untouched', () => {
    expect(world.paths).toBe(sim.paths);
    expect(world.pathWidth).toBe(settlement.pathWidth);
    expect(world.decorations).toBe(sim.decorations);
  });
});
