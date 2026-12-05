import { createBuildRules, seaDistance, type Sea } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import {
  cellCenter,
  cellIndexAt,
  createNavGrid,
  isOpenGroundCell,
  isWalkable,
  isWaterCell,
} from '../nav/navGrid.js';
import { findRegions } from '../nav/regions.js';
import { findLandZones, HUB_ZONE, NO_ZONE, zoneHubOf } from '../nav/zones.js';
import { worldFingerprint } from '../test/fingerprint.js';
import { SEA_MAP, TOWN } from '../test/fixtures.js';
import { createWorld } from './createWorld.js';

const world = createWorld(SEA_MAP, TOWN);
const sea = world.water.sea as Sea;
const corners = [
  { x: -60, z: -60 },
  { x: 60, z: 60 },
  { x: 60, z: -60 },
  { x: -60, z: 60 },
];
/** Beside each corner's house: open ground (the house itself blocks its cells). */
const besideHouse = corners.map((c) => ({ x: c.x + 6, z: c.z + 6 }));

describe('sea', () => {
  it('has the shape its definition asks for', () => {
    expect(sea).not.toBeNull();
    const water = (x: number, z: number) => seaDistance(sea, x, z) > 0;
    // Hub and necks are dry; moat and bays are water (well clear of the shoreline noise).
    expect(water(0, 0)).toBe(false);
    expect(water(22, 22)).toBe(false); // a neck, in the middle of the moat
    expect(water(-22, 22)).toBe(false);
    expect(water(0, -32)).toBe(true); // the moat, between two necks
    expect(water(32, 0)).toBe(true);
    expect(water(0, -80)).toBe(true); // a bay, out to the playable edge
    expect(water(95, 0)).toBe(true);
    for (const c of corners) expect(water(c.x, c.z)).toBe(false);
    // The bays end a little beyond the playable edge, under the border mountains.
    expect(water(0, -125)).toBe(false);
  });

  it('carves its bed below the surface and keeps the land above it', () => {
    const nav = createNavGrid(world);
    let water = 0;
    for (let i = 0; i < nav.flags.length; i++) {
      const c = cellCenter(nav, i);
      const height = world.heights.getHeightAt(c.x, c.z);
      if (isWaterCell(nav, i)) {
        water++;
        expect(height).toBeLessThanOrEqual(sea.level);
      } else if (isOpenGroundCell(nav, i)) {
        expect(height).toBeGreaterThan(sea.level);
      }
    }
    expect(water).toBeGreaterThan(5000);
    // Deep in a bay, even where the border mountains rise: the full depth.
    expect(world.heights.getHeightAt(0, -60)).toBeCloseTo(sea.level - sea.depth, 5);
    expect(world.heights.getHeightAt(0, -99)).toBeCloseTo(sea.level - sea.depth, 5);
  });

  it('is never walkable or buildable, and no tree or rock stands in it', () => {
    const build = createBuildRules(SEA_MAP, world.water);
    for (const p of [
      { x: 0, z: -32 },
      { x: 0, z: -80 },
      { x: 80, z: 0 },
    ]) {
      expect(world.water.isWater(p.x, p.z)).toBe(true);
      expect(build.isBuildable(p.x, p.z)).toBe(false);
      expect(isWalkable(createNavGrid(world), p.x, p.z)).toBe(false);
    }
    expect(world.decorations.length).toBeGreaterThan(100);
    for (const d of world.decorations) expect(world.water.isWater(d.x, d.z)).toBe(false);
  });

  it('joins the four corners only through the hub', () => {
    // Without trees, so the test is about the ground alone.
    const nav = createNavGrid(world, () => true);
    const { of } = findRegions(nav, null);
    const regions = besideHouse.map((p) => of[cellIndexAt(nav, p.x, p.z)]);
    expect(regions[0]).toBeGreaterThan(0);
    expect(new Set(regions).size).toBe(1);

    const zones = findLandZones(nav, zoneHubOf(world));
    const homes = besideHouse.map((p) => zones.of[cellIndexAt(nav, p.x, p.z)] as number);
    for (const zone of homes) expect(zone).toBeGreaterThan(HUB_ZONE);
    expect(new Set(homes).size).toBe(4);
    expect(zones.of[cellIndexAt(nav, 0, 0)]).toBe(HUB_ZONE);
    expect(zones.of[cellIndexAt(nav, 0, -80)]).toBe(NO_ZONE);
    // Each home is a big piece of land; any other zone is a scrap (a tiny islet at most).
    const big = zones.sizes.flatMap((size, zone) => (zone > HUB_ZONE && size > 500 ? [zone] : []));
    expect([...big].sort()).toEqual([...homes].sort());
  });

  it('comes out the same every time', () => {
    expect(worldFingerprint(createWorld(SEA_MAP, TOWN))).toBe(worldFingerprint(world));
  });
});

describe('land zones without a sea', () => {
  it('make every connected piece of land a zone, with an empty hub', () => {
    const nav = createNavGrid(world, () => true);
    const zones = findLandZones(nav, null);
    expect(zones.sizes[HUB_ZONE]).toBe(0);
    // The sea map without its hub: hub and necks join all four corners into one zone.
    const homes = besideHouse.map((p) => zones.of[cellIndexAt(nav, p.x, p.z)]);
    expect(new Set(homes).size).toBe(1);
  });
});
