import {
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  STARTING_RESOURCES,
  THE_DEEP_MAP,
  type BuildingId,
  type ResourceAmounts,
} from '@roe/game-data';
import {
  carveCave,
  caveGloom,
  caveZoneAt,
  createBaseHeightField,
  createHeightField,
  resolveCave,
  toSlotPoint,
  type Vec2,
} from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { aiKnowledge } from '../ai/knowledge.js';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { createSimContext } from '../context/simContext.js';
import {
  cellCenter,
  createNavGrid,
  isWalkable,
  isWalkableCell,
  NAV_RULES,
} from '../nav/navGrid.js';
import { checkPlacement } from '../rules/placement.js';
import { planWall } from '../rules/walls.js';
import { createInitialState, type BuildingInstance, type GameState } from '../state/gameState.js';
import { stepGame } from '../tick/stepGame.js';
import { worldFingerprint } from '../test/fingerprint.js';
import { createWorld } from './createWorld.js';

const world = createWorld(THE_DEEP_MAP, SKIRMISH_SETTLEMENT);
const cave = resolveCave(THE_DEEP_MAP);
if (!cave) throw new Error('The Deep has no cave');
const state = createInitialState(world);
const ctx = createSimContext(world, state);
const grid = createNavGrid(world);
const slots = THE_DEEP_MAP.startSlots;
/** The square in front of each start's Town Hall. */
const squares = slots.map((slot) => toSlotPoint(slot, { x: 3, z: 0.5 }));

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
const spread = (values: readonly number[]) =>
  (Math.max(...values) - Math.min(...values)) / Math.min(...values);
const mouth = (i: number): Vec2 => {
  const way = cave.ways[i];
  if (!way) throw new Error('no such entrance');
  return { x: way.ux * cave.mouthDistance, z: way.uz * cave.mouthDistance };
};

describe('a map without a cave', () => {
  it('gets its height field back as it was', () => {
    const base = createBaseHeightField(SKIRMISH_MAP);
    expect(carveCave(base, null)).toBe(base);
    expect(resolveCave(SKIRMISH_MAP)).toBeNull();
    expect(createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT).cave).toBeNull();
  });
});

describe('The Deep', () => {
  it('is the same world every time', () => {
    expect(worldFingerprint(createWorld(THE_DEEP_MAP, SKIRMISH_SETTLEMENT))).toBe(
      worldFingerprint(world),
    );
    // Pinned: a change of the map or of how caves are carved shows up here.
    expect(worldFingerprint(world)).toMatchInlineSnapshot(`"143e53b5a5939f"`);
  });

  it('stops every road at the mountain: none crosses the cave', () => {
    expect(world.paths.flat().filter((p) => caveZoneAt(cave, p.x, p.z) !== null)).toEqual([]);
    // Every start still has all its roads (each cut short or whole, never lost).
    const perStart = SKIRMISH_SETTLEMENT.paths.length;
    expect(world.paths.length).toBe(perStart * slots.length);
    expect(world.paths.every((path) => path.length >= 2)).toBe(true);
    // And the open maps keep theirs whole.
    const open = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
    expect(open.paths.length).toBe(perStart * SKIRMISH_MAP.startSlots.length);
  });

  it('has a flat floor far below the hills, a mountain above it and open ground beyond', () => {
    const h = (x: number, z: number) => createHeightField(THE_DEEP_MAP).getHeightAt(x, z);
    expect(h(0, 0)).toBeLessThan(-2);
    expect(h(20, -15)).toBeLessThan(-2);
    // The massif's top (between the floor's rim and the flank).
    const top = cave.radius + cave.plateau - 1;
    expect(h(top, 0) > 15 || h(0, top) > 15).toBe(true);
    // Outside the mountain on the side with no ramp (south-west): ordinary hills.
    const outside = createBaseHeightField(THE_DEEP_MAP);
    expect(h(-70, 70)).toBe(outside.getHeightAt(-70, 70));
  });

  it('keeps the floor level enough to build on', () => {
    const floor: number[] = [];
    for (let x = -36; x <= 36; x += 1) {
      for (let z = -36; z <= 36; z += 1) {
        if (Math.hypot(x, z) <= 36) floor.push(world.heights.getHeightAt(x, z));
      }
    }
    expect(Math.max(...floor) - Math.min(...floor)).toBeLessThan(1.5);
  });

  it('has no trees or rocks in the cave, on its ramps or on the massif', () => {
    const inside = world.decorations.filter((d) => caveZoneAt(cave, d.x, d.z) !== null);
    expect(inside).toEqual([]);
    // The forests outside are untouched: plenty remain.
    expect(world.decorations.length).toBeGreaterThan(5000);
  });

  describe('on the ground', () => {
    const cellIndex = (x: number, z: number) =>
      Math.floor((z - grid.originZ) / NAV_RULES.cellSize) * grid.cols +
      Math.floor((x - grid.originX) / NAV_RULES.cellSize);

    /** Cells reachable from `start` on foot, with the ramps' cells optionally closed. */
    function reach(start: Vec2, closed: (x: number, z: number) => boolean) {
      const seen = new Uint8Array(grid.cols * grid.rows);
      const stack = [cellIndex(start.x, start.z)];
      seen[stack[0] as number] = 1;
      const cells: number[] = [];
      while (stack.length > 0) {
        const cell = stack.pop() as number;
        cells.push(cell);
        const col = cell % grid.cols;
        for (const next of [cell - 1, cell + 1, cell - grid.cols, cell + grid.cols]) {
          if (next < 0 || next >= seen.length || seen[next]) continue;
          if (Math.abs((next % grid.cols) - col) > 1) continue;
          if (!isWalkableCell(grid, next)) continue;
          const c = cellCenter(grid, next);
          if (closed(c.x, c.z)) continue;
          seen[next] = 1;
          stack.push(next);
        }
      }
      return cells.map((i) => cellCenter(grid, i));
    }

    it('lets every start walk into the cave through its ramp', () => {
      const centre = { x: 0, z: 0 };
      expect(isWalkable(grid, centre.x, centre.z)).toBe(true);
      for (const square of squares) {
        const route = ctx.paths.findPath(square, centre);
        const end = route.waypoints.at(-1) as Vec2;
        expect(Math.hypot(end.x - centre.x, end.z - centre.z)).toBeLessThan(1);
      }
    });

    it('is closed to anyone but through the ramps: the rock cannot be climbed', () => {
      const throats = (x: number, z: number) => caveZoneAt(cave, x, z) === 'throat';
      const sealed = reach({ x: 0, z: 0 }, throats);
      expect(sealed.length).toBeGreaterThan(3000);
      // Without the ramps the cave is all there is: nothing outside the massif is reachable.
      expect(sealed.filter((p) => caveZoneAt(cave, p.x, p.z) === null)).toEqual([]);
      // With them it joins the rest of the map.
      const open = reach({ x: 0, z: 0 }, () => false);
      expect(open.length).toBeGreaterThan(sealed.length * 10);
    });

    it('has ramps wide and gentle enough to walk, for big units too', () => {
      const widths: number[] = [];
      const slopes: number[] = [];
      cave.ways.forEach((way, i) => {
        let previous: number | null = null;
        for (let t = cave.radius + 2; t <= cave.mouthDistance - 6; t += 1) {
          const at = (s: number) => ({ x: way.ux * t + way.nx * s, z: way.uz * t + way.nz * s });
          // The walkable stretch across the ramp through its middle.
          let run = 0;
          for (let s = -way.width / 2 - 2; s <= way.width / 2 + 2; s += 0.5) {
            const p = at(s);
            if (isWalkable(grid, p.x, p.z)) run += 0.5;
          }
          widths.push(run);
          const middle = at(0);
          const h = world.heights.getHeightAt(middle.x, middle.z);
          if (previous !== null) slopes.push(Math.abs(h - previous));
          previous = h;
        }
        expect(isWalkable(grid, mouth(i).x, mouth(i).z)).toBe(true);
      });
      expect({
        narrowest: Math.min(...widths),
        steepest: Math.round(Math.max(...slopes) * 100) / 100,
      }).toMatchInlineSnapshot(`
        {
          "narrowest": 11.5,
          "steepest": 0.17,
        }
      `);
      expect(Math.min(...widths)).toBeGreaterThanOrEqual(8);
      expect(Math.max(...slopes)).toBeLessThan(0.6);
    });

    it('gives every start an equally long way into the cave', () => {
      const inward = squares.map((square) => routeLength(square, { x: 0, z: 0 }));
      expect(spread(inward)).toBeLessThan(0.02);
      // Two players, opposite corners: each also has the same way to every ramp's mouth.
      const first = slots.slice(0, 2).map((_, s) => routeLength(squares[s] as Vec2, mouth(s)));
      expect(spread(first)).toBeLessThan(0.02);
      const third = slots.slice(0, 2).map((_, s) => routeLength(squares[s] as Vec2, mouth(2)));
      expect(spread(third)).toBeLessThan(0.05);
      expect({
        inward: inward.map(Math.round),
        ownMouth: first.map(Math.round),
        thirdMouth: third.map(Math.round),
      }).toMatchInlineSnapshot(`
        {
          "inward": [
            142,
            142,
            142,
          ],
          "ownMouth": [
            68,
            68,
          ],
          "thirdMouth": [
            163,
            161,
          ],
        }
      `);
    });
  });

  describe('building', () => {
    const place = (building: BuildingId, x: number, z: number) =>
      checkPlacement(world, state, { type: 'placeBuilding', building, x, z, quarterTurns: 0 });

    it('allows mines and storehouses on the floor and nothing else', () => {
      expect(place('storehouse', 0, 0).issues).not.toContain('cave');
      expect(place('barracks', 0, 0).issues).toContain('cave');
      expect(place('house', 10, 10).issues).toContain('cave');
    });

    it('keeps the ramps and the rock clear of everything', () => {
      const way = cave.ways[0];
      if (!way) throw new Error('no entrance');
      // On the ramp, a little beyond the floor's rim, and in the rock beside it.
      expect(
        place('storehouse', Math.round(way.ux * 48), Math.round(way.uz * 48)).issues,
      ).toContain('cave');
      expect(place('storehouse', 50, 0).issues).toContain('cave');
      expect(place('house', 50, 0).issues).toContain('cave');
    });

    it('lets nobody wall a ramp shut', () => {
      // Across the south-east ramp (it runs along x = z), on one of a wall's 8 directions.
      const plan = planWall(world, state, 'palisade', { x: 34, z: 44 }, { x: 44, z: 34 });
      expect(plan.segments.length).toBeGreaterThan(0);
      for (const segment of plan.segments) {
        expect(segment.status).toBe('blocked');
        expect(segment.issues).toContain('cave');
      }
    });

    it('leaves the open ground outside as it was', () => {
      const [x, z] = [-70, 70];
      expect(place('storehouse', x, z).issues).not.toContain('cave');
      expect(place('house', x, z).issues).not.toContain('cave');
    });
  });

  describe('the ore in the cave', () => {
    const ore = THE_DEEP_MAP.deposits.filter((d) => caveZoneAt(cave, d.x, d.z) === 'floor');
    const mineOf = { iron: 'ironMine', gold: 'goldMine' } as const;

    it('is four deposits, mirrored like the starts, on the floor and clear of the ramps', () => {
      expect(ore.map((d) => d.kind).sort()).toEqual(['gold', 'gold', 'iron', 'iron']);
      // Mirror across the line from the north-east to the south-west corner: (x, z) → (-z, -x).
      for (const d of ore) {
        expect(ore.some((o) => o.kind === d.kind && o.x === -d.z && o.z === -d.x)).toBe(true);
        // Whole deposit on the floor, and off every ramp's line.
        expect(Math.hypot(d.x, d.z) + d.radius).toBeLessThan(cave.radius - 4);
        for (const way of cave.ways) {
          expect(Math.abs(d.x * way.nx + d.z * way.nz)).toBeGreaterThan(
            d.radius + way.width / 2 - 4,
          );
        }
      }
      // The map's other deposits are the starts' own (an iron and a gold each), outside the cave.
      expect(THE_DEEP_MAP.deposits.length - ore.length).toBe(6);
    });

    it('lets anyone build a mine on each deposit and a storehouse beside it', () => {
      for (const d of ore) {
        const mine = checkPlacement(world, state, {
          type: 'placeBuilding',
          building: mineOf[d.kind as 'iron' | 'gold'],
          x: Math.round(d.x),
          z: Math.round(d.z),
          quarterTurns: 0,
        });
        expect(mine.issues).toEqual([]);
        const store = checkPlacement(world, state, {
          type: 'placeBuilding',
          building: 'storehouse',
          x: Math.round(d.x * (1 - 8 / Math.hypot(d.x, d.z))),
          z: Math.round(d.z * (1 - 8 / Math.hypot(d.x, d.z))),
          quarterTurns: 0,
        });
        expect(store.issues).toEqual([]);
      }
    });

    it('is within reach on foot of every start, by about the same walk for opposite starts', () => {
      const walks = squares.map((square) => ore.map((d) => routeLength(square, d)));
      for (const walk of walks) {
        for (const length of walk) expect(Number.isFinite(length) && length < 400).toBe(true);
      }
      // Each of the two opposite starts' nearest iron and gold lie equally far (mirror image).
      const nearest = (walk: readonly number[], kind: string) =>
        Math.min(...walk.filter((_, i) => ore[i]?.kind === kind));
      for (const kind of ['iron', 'gold']) {
        const pair = [0, 1].map((s) => nearest(walks[s] as number[], kind));
        expect(spread(pair)).toBeLessThan(0.03);
      }
    });

    it('is mined with a storehouse beside it: short trips, not the long walk home', () => {
      const deposit = ore.find((d) => d.kind === 'iron') as (typeof ore)[number];
      const initial = createInitialState(world, {
        owner: 'alice',
        resources: { ...STARTING_RESOURCES, food: 6, iron: 0 },
      });
      const at = (id: number, type: BuildingId, x: number, z: number): BuildingInstance => ({
        id,
        type,
        x,
        z,
        rotation: 0,
        ownerId: 'alice',
        status: 'complete',
      });
      const first = initial.nextEntityId;
      const withMine = {
        ...initial,
        // The orcs that guard the ore are beaten already (this is about the walk, not the fight).
        units: initial.units.filter((u) => u.ownerId !== MONSTER_PLAYER),
        buildings: [
          ...initial.buildings,
          at(first, 'ironMine', deposit.x, deposit.z),
          at(first + 1, 'storehouse', deposit.x - 8, deposit.z + 6),
        ],
        nextEntityId: first + 2,
      };
      const run = createSimContext(world, withMine);
      let current: GameState = withMine;
      for (let i = 0; i < 3000; i++) current = stepGame(run, current).state;
      const stock = current.stocks.alice as ResourceAmounts;
      expect(stock.iron).toBe(6);
      expect(stock.food).toBe(0);
    });

    it('is unknown to computer players: they neither mine nor fight there', () => {
      const knowledge = aiKnowledge(ctx, state, 'alice');
      expect(knowledge.deposits.length).toBe(THE_DEEP_MAP.deposits.length - ore.length);
      expect(knowledge.deposits.every((d) => caveZoneAt(cave, d.x, d.z) === null)).toBe(true);
      // Maps without a cave keep the very same array.
      const open = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
      const openCtx = createSimContext(open, createInitialState(open));
      expect(aiKnowledge(openCtx, createInitialState(open), 'alice').deposits).toBe(open.deposits);
    });
  });

  it('is darkest on the floor and bright on the open ground', () => {
    expect(caveGloom(cave, 0, 0)).toBe(1);
    expect(caveGloom(cave, -80, 80)).toBe(0);
    const way = cave.ways[0];
    if (!way) throw new Error('no entrance');
    const along = (t: number) => caveGloom(cave, way.ux * t, way.uz * t);
    expect(along(cave.radius + 4)).toBeGreaterThan(along(cave.radius + 20));
    expect(along(cave.mouthDistance)).toBeLessThan(0.05);
  });
});
