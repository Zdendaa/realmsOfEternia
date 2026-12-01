import {
  BUILDINGS,
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  type BuildingId,
} from '@roe/game-data';
import { toSlotPoint } from '@roe/shared';
import { createWorld } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { decorateWorld } from './decorateWorld';
import { copyGroundMask, createGroundMask, groundDistanceAt } from './villageGround';
import { doorstepPaving, pavingAt, stampPaving, streetPaving } from './villagePaving';

const building = (id: BuildingId, modelPath?: string) => ({
  definition: BUILDINGS[id],
  footprint: BUILDINGS[id].footprint,
  x: 0,
  z: 0,
  rotation: 0,
  modelPath,
});

/** The mean offset along X of what a doorstep paves. */
function doorstepMiddle(modelPath: string) {
  const mask = createGroundMask(32, 1);
  const doorstep = doorstepPaving(building('house', modelPath));
  if (!doorstep) throw new Error('a house has a doorstep');
  stampPaving(mask, doorstep);
  let sum = 0;
  let count = 0;
  for (let x = -6; x <= 6; x += 0.25) {
    for (let z = -6; z <= 6; z += 0.25) {
      if (pavingAt(mask, x + 0.125, z + 0.125) < 0.5) continue;
      sum += x + 0.125;
      count++;
    }
  }
  return sum / count;
}

describe('paving', () => {
  it('is whole near the square and thins to nothing along a main street', () => {
    const mask = createGroundMask(64, 1);
    const road = [
      { x: 0, z: 0 },
      { x: 30, z: 0 },
    ];
    stampPaving(mask, streetPaving(road, { x: 0, z: 0 }, 1));
    const mean = (from: number, to: number) => {
      let sum = 0;
      for (let x = from; x < to; x += 0.25) sum += pavingAt(mask, x, 0.1);
      return sum / ((to - from) / 0.25);
    };
    expect(mean(1, 6)).toBe(1);
    expect(mean(8, 11)).toBeGreaterThan(mean(11, 14));
    expect(mean(11, 14)).toBeGreaterThan(mean(14, 17));
    expect(mean(18, 28)).toBe(0);
    expect(pavingAt(mask, 3, 3)).toBe(0);
  });

  it('gives a doorstep only to buildings with a door, without a solid bed', () => {
    expect(doorstepPaving(building('well'))).toBeNull();
    expect(doorstepPaving(building('field'))).toBeNull();
    expect(doorstepPaving(building('market'))).toBeNull();
    const mask = createGroundMask(32, 1);
    const doorstep = doorstepPaving(building('house'));
    if (!doorstep) throw new Error('a house has a doorstep');
    stampPaving(mask, doorstep);
    const inFront = pavingAt(mask, 0, BUILDINGS.house.footprint.d / 2);
    expect(inFront).toBeGreaterThan(0.8);
    expect(inFront).toBeLessThan(0.94);
  });

  it('moves the doorstep to the stairs of the house that has them at the side', () => {
    const [plain, stairs] = BUILDINGS.house.modelVariants;
    expect(doorstepMiddle(plain)).toBeCloseTo(0, 1);
    expect(doorstepMiddle(stairs)).toBeGreaterThan(0.35);
  });

  it('leaves the world mask alone when a copy gains a doorstep', () => {
    const base = createGroundMask(32, 1);
    const live = copyGroundMask(base);
    const doorstep = doorstepPaving(building('house'));
    if (!doorstep || !stampPaving(live, doorstep)) throw new Error('the doorstep paved nothing');
    expect(base.paving.some((byte) => byte > 0)).toBe(false);
  });
});

describe.each([
  ['prototype', PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT],
  ['skirmish', SKIRMISH_MAP, SKIRMISH_SETTLEMENT],
] as const)('the %s village paving', (_, map, settlement) => {
  const sim = createWorld(map, settlement);
  const world = decorateWorld(sim, settlement);

  it('covers the square of every start and lies on gravel', () => {
    for (const slot of sim.slots) {
      const middle = toSlotPoint(slot, { x: 4, z: 2 });
      expect(pavingAt(world.ground, middle.x, middle.z)).toBe(1);
    }
    const { texels, size, paving } = world.ground;
    let stray = 0;
    for (let i = 0; i < paving.length; i++) {
      if ((paving[i] as number) < 128) continue;
      const x = (((i % texels) + 0.5) / texels) * size - size / 2;
      const z = ((Math.floor(i / texels) + 0.5) / texels) * size - size / 2;
      if (groundDistanceAt(world.ground, x, z) < 0) stray++;
    }
    expect(stray).toBe(0);
  });

  it('stays in the village: roads are plain gravel further out', () => {
    for (const slot of sim.slots) {
      const middle = toSlotPoint(slot, { x: 4, z: 2 });
      for (const path of sim.paths) {
        for (const p of path) {
          const out = Math.hypot(p.x - middle.x, p.z - middle.z);
          if (out < 20 || out > 40) continue;
          // Doorsteps of outlying buildings are paved; the road itself is not.
          const nearDoor = sim.buildings.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 7);
          if (!nearDoor) expect(pavingAt(world.ground, p.x, p.z)).toBe(0);
        }
      }
    }
  });
});
