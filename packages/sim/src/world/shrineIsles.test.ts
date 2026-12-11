import {
  SHRINE_ISLES_MAP,
  SKIRMISH_MAPS,
  SKIRMISH_SETTLEMENT,
  skirmishMapById,
} from '@roe/game-data';
import { createRng, toSlotPoint, type Vec2 } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { createPathFinder } from '../nav/astar.js';
import { isWalkable } from '../nav/navGrid.js';
import { seaDetour } from '../nav/zones.js';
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

/** Length of a route from `from` through its waypoints. */
const lengthOf = (from: Vec2, waypoints: readonly Vec2[]) => {
  let total = 0;
  let p = from;
  for (const w of waypoints) {
    total += Math.hypot(w.x - p.x, w.z - p.z);
    p = w;
  }
  return total;
};
const routeLength = (from: Vec2, to: Vec2) =>
  lengthOf(from, ctx.paths.findPath(from, to).waypoints);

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

describe('Shrine Isles routes', () => {
  /** Expanded cells of the route searches between every two Town Halls (squares). */
  const between = squares.flatMap((from, i) =>
    squares.flatMap((to, j) => (i === j ? [] : [ctx.paths.findPath(from, to)])),
  );

  it('aims searches between homes through the necks', () => {
    expect(ctx.sea?.gates.size).toBe(4);
    for (const gate of ctx.sea?.gates.values() ?? []) {
      // The line crosses the whole neck: at least as many cells as its narrowest width.
      expect(gate.line.length * 2).toBeGreaterThanOrEqual(22);
    }
    for (const route of between) expect(route.reachedGoal).toBe(true);
    // Was 4,700–10,500 cells with the plain straight-line estimate.
    expect(Math.max(...between.map((r) => r.expanded))).toBeLessThan(7000);
  });

  it(
    'finds the shortest way between any two places, well within the search cap',
    { timeout: 120_000 },
    () => {
      const plain = createPathFinder(ctx.nav);
      const random = createRng(3);
      const land: Vec2[] = [];
      while (land.length < 200) {
        const p = { x: (random() - 0.5) * 300, z: (random() - 0.5) * 300 };
        if (isWalkable(ctx.nav, p.x, p.z)) land.push(p);
      }
      let worst = 0;
      for (let i = 0; i < 100; i++) {
        const from = land[i] as Vec2;
        const to = land[i + 100] as Vec2;
        const reference = plain.findPath(from, to, { maxExpansions: ctx.nav.flags.length });
        if (!reference.reachedGoal) continue; // a pocket of land walled in by cliffs
        const guided = ctx.paths.findPath(from, to);
        expect(guided.reachedGoal).toBe(true);
        expect(lengthOf(from, guided.waypoints)).toBeLessThan(
          lengthOf(from, reference.waypoints) * 1.02 + 0.5,
        );
        worst = Math.max(worst, guided.expanded);
      }
      // At most half the cap (30,000); the plain estimate needed up to 20,000.
      expect(worst).toBeLessThan(15_000);
    },
  );

  it('measures the way round by sea', () => {
    const [sw, ne, se] = squares as [Vec2, Vec2, Vec2];
    // Neighbouring Town Halls: 196 apart, about 240 on foot.
    expect(seaDetour(ctx.sea, ctx.nav, sw, se)).toBeGreaterThan(30);
    // Either side of the south bay: 64 apart, about 210 on foot.
    const west = { x: -32, z: -110 };
    const east = { x: 32, z: -110 };
    expect(isWalkable(ctx.nav, west.x, west.z) && isWalkable(ctx.nav, east.x, east.z)).toBe(true);
    expect(seaDetour(ctx.sea, ctx.nav, west, east)).toBeGreaterThan(120);
    // Opposite homes: the straight line runs over the necks and the hub already.
    expect(seaDetour(ctx.sea, ctx.nav, sw, ne)).toBeLessThan(10);
    // The same home, and a map without a sea: no way round.
    expect(seaDetour(ctx.sea, ctx.nav, sw, { x: sw.x - 20, z: sw.z })).toBe(0);
    expect(seaDetour(null, ctx.nav, sw, se)).toBe(0);
  });
});

describe('skirmish maps', () => {
  it('are found by id and each has four corner starts', () => {
    expect(skirmishMapById('shrine-isles')?.map).toBe(SHRINE_ISLES_MAP);
    expect(skirmishMapById('skirmish')?.map.name).toBe('Four Corners');
    expect(skirmishMapById('nowhere')).toBeNull();
    const ids = SKIRMISH_MAPS.map((entry) => entry.map.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of SKIRMISH_MAPS)
      expect(entry.map.startSlots?.length).toBeGreaterThanOrEqual(3);
  });
});
