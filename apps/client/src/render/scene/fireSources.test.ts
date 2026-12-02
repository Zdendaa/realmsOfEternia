import { BUILDINGS } from '@roe/game-data';
import type { BuildingInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import {
  canBurn,
  fireLevel,
  fireSources,
  FIRE_RULES,
  nearestTo,
  roofHeight,
  type FireSources,
} from './fireSources';

const house = (id: number, rotation = 0): BuildingInstance => ({
  id,
  type: 'house',
  x: 10,
  z: -4,
  rotation,
  ownerId: 'me',
  status: 'complete',
});
const sources = (building: BuildingInstance, level: 0 | 1 | 2): FireSources => {
  const out: FireSources = { flames: [], smoke: [] };
  fireSources(building, level, 2, out);
  return out;
};

describe('fire on damaged buildings', () => {
  it('starts below 60 % health, blazes below 30 %, stops when repaired above', () => {
    expect(FIRE_RULES).toMatchObject({ smokeBelow: 0.6, blazeBelow: 0.3 });
    expect(fireLevel(100, 100)).toBe(0);
    expect(fireLevel(60, 100)).toBe(0);
    expect(fireLevel(59, 100)).toBe(1);
    expect(fireLevel(30, 100)).toBe(1);
    expect(fireLevel(29, 100)).toBe(2);
    expect(fireLevel(0, 100)).toBe(2);
    expect(fireLevel(0, 0)).toBe(0);
  });

  it('never sets walls or gates on fire', () => {
    expect(canBurn('house')).toBe(true);
    expect(canBurn('woodenTower')).toBe(true);
    expect(canBurn('palisade')).toBe(false);
    expect(canBurn('palisadeGate')).toBe(false);
  });

  it('burns in one place when smouldering, three when blazing, on the roof', () => {
    expect(sources(house(1), 0)).toEqual({ flames: [], smoke: [] });
    const smoulder = sources(house(1), 1);
    expect([smoulder.flames.length, smoulder.smoke.length]).toEqual([1, 1]);
    const blaze = sources(house(1), 2);
    expect([blaze.flames.length, blaze.smoke.length]).toEqual([3, 2]);
    const { w, d } = BUILDINGS.house.footprint;
    const reach = Math.hypot(w, d) / 2;
    for (const p of [...blaze.flames, ...blaze.smoke]) {
      expect(Math.hypot(p.x - 10, p.z + 4)).toBeLessThan(reach);
      expect(p.y).toBeGreaterThan(2);
      expect(p.y).toBeLessThanOrEqual(2 + roofHeight('house'));
    }
    // One emitter id per building and spot, never shared between buildings.
    const ids = [...blaze.flames, ...blaze.smoke, ...sources(house(2), 2).flames].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('turns the spots with the building', () => {
    const [straight] = sources(house(1, 0), 1).flames;
    const [turned] = sources(house(1, Math.PI), 1).flames;
    expect(turned?.x).toBeCloseTo(20 - (straight?.x ?? 0));
    expect(turned?.z).toBeCloseTo(-8 - (straight?.z ?? 0));
  });

  it('draws only the burning buildings nearest the camera', () => {
    const items = [0, 50, 10, 30, 20].map((x) => ({ x, z: 0 }));
    expect(nearestTo(items, { x: 12, z: 0 }, 2).map((i) => i.x)).toEqual([10, 20]);
    expect(nearestTo(items.slice(0, 2), { x: 0, z: 0 }, 5)).toHaveLength(2);
  });
});
