import {
  SHRINE_ISLES_MAP,
  SKIRMISH_MAPS,
  SKIRMISH_SETTLEMENT,
  skirmishMapById,
} from '@roe/game-data';
import { toSlotPoint, type Vec2 } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { checkPlacement } from '../rules/placement.js';
import { createInitialState } from '../state/gameState.js';
import { checkLandRoutes, maxCrossReach } from './landRoutes.js';
import { createWorld } from './createWorld.js';

const world = createWorld(SHRINE_ISLES_MAP, SKIRMISH_SETTLEMENT);
const state = createInitialState(world);
const ctx = createSimContext(world, state);
const slots = SHRINE_ISLES_MAP.startSlots;
/** The square in front of each start's Town Hall. */
const squares = slots.map((slot) => toSlotPoint(slot, { x: 3, z: 0.5 }));
const middleOre = SHRINE_ISLES_MAP.deposits.slice(-4);

const routeLength = (from: Vec2, to: Vec2) => {
  const { waypoints } = ctx.paths.findPath(from, to);
  let total = 0;
  let p = from;
  for (const w of waypoints) {
    total += Math.hypot(w.x - p.x, w.z - p.z);
    p = w;
  }
  return total;
};

/** Largest relative difference between values, as a share of the smallest. */
const spread = (values: readonly number[]) =>
  (Math.max(...values) - Math.min(...values)) / Math.min(...values);

const within = (p: Vec2, q: Vec2, radius: number) => Math.hypot(p.x - q.x, p.z - q.z) < radius;

describe('Shrine Isles', () => {
  const report = checkLandRoutes(world, { minNeck: 22, minWaterGap: maxCrossReach() + 4 });

  it('joins the starts only through the hub, over wide necks, across wide water', () => {
    expect(report.issues).toEqual([]);
    // Written down so a review sees the margins (and a change of them shows in the diff).
    expect({
      reach: maxCrossReach(),
      necks: report.neckWidths,
      gap: Math.round(report.minWaterGap * 10) / 10,
    }).toMatchInlineSnapshot(`
      {
        "gap": 36,
        "necks": [
          27,
          25.5,
          25,
          28.5,
        ],
        "reach": 28,
      }
    `);
  });

  it('gives every start an equally long way to the Shrine and to a gold and an iron', () => {
    const toShrine = squares.map((square) => {
      const d = Math.hypot(square.x, square.z);
      // The capture ring's edge on the start's own side.
      return routeLength(square, { x: (square.x / d) * 8, z: (square.z / d) * 8 });
    });
    expect(spread(toShrine)).toBeLessThan(0.03);
    for (const kind of ['gold', 'iron'] as const) {
      const nearest = squares.map((square) =>
        Math.min(...middleOre.filter((d) => d.kind === kind).map((d) => routeLength(square, d))),
      );
      expect(spread(nearest)).toBeLessThan(0.03);
    }
    expect({
      shrine: toShrine.map(Math.round),
    }).toMatchInlineSnapshot(`
      {
        "shrine": [
          134,
          134,
          134,
          134,
        ],
      }
    `);
  });

  it('gives every start about as much land, wood and stone', () => {
    const land = report.homes.map((zone) => report.zones.sizes[zone] as number);
    expect(spread(land)).toBeLessThan(0.1);
    const near = (kind: 'tree' | 'rock') =>
      slots.map(
        (slot) => world.decorations.filter((d) => d.kind === kind && within(d, slot, 70)).length,
      );
    const trees = near('tree');
    const rocks = near('rock');
    // The home groves and quarries are the same for everyone; the scattered forest and rocks
    // come from the seed (as on Four Corners, where trees differ by 36 % and rocks by 16 % by
    // this measure). The seed was picked from 80 for the most even map that passes the rest.
    expect(spread(trees)).toBeLessThan(0.5);
    expect(Math.min(...trees)).toBeGreaterThan(300);
    expect(spread(rocks)).toBeLessThan(0.15);
    expect({ land, trees, rocks }).toMatchInlineSnapshot(`
      {
        "land": [
          18508,
          18107,
          18220,
          18354,
        ],
        "rocks": [
          46,
          45,
          49,
          46,
        ],
        "trees": [
          545,
          571,
          398,
          523,
        ],
      }
    `);
  });

  it('has room for a mine on every deposit, and fills every quarry', () => {
    for (const deposit of SHRINE_ISLES_MAP.deposits) {
      const building = deposit.kind === 'gold' ? 'goldMine' : 'ironMine';
      const fits = [0, 1, 2, 3].some(
        (quarterTurns) =>
          checkPlacement(world, state, {
            type: 'placeBuilding',
            building,
            x: deposit.x,
            z: deposit.z,
            quarterTurns,
          }).ok,
      );
      expect(fits, `${deposit.kind} at ${deposit.x}, ${deposit.z}`).toBe(true);
    }
    for (const grove of SHRINE_ISLES_MAP.groves) {
      const placed = world.decorations.filter(
        (d) => d.kind === grove.kind && within(d, grove, grove.radius + 0.01),
      ).length;
      expect(placed, `${grove.kind} grove at ${grove.x}, ${grove.z}`).toBeGreaterThanOrEqual(
        grove.count,
      );
    }
  });
});

describe('skirmish maps', () => {
  it('are found by id and each has four corner starts', () => {
    expect(skirmishMapById('shrine-isles')?.map).toBe(SHRINE_ISLES_MAP);
    expect(skirmishMapById('skirmish')?.map.name).toBe('Four Corners');
    expect(skirmishMapById('nowhere')).toBeNull();
    const ids = SKIRMISH_MAPS.map((entry) => entry.map.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of SKIRMISH_MAPS) expect(entry.map.startSlots?.length).toBe(4);
  });
});
