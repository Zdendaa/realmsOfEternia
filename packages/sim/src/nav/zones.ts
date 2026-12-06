import type { Vec2 } from '@roe/shared';
import type { SimWorld } from '../world/createWorld.js';
import { cellCenter, cellIndexAt, isOpenGroundCell, NAV_RULES, type NavGrid } from './navGrid.js';

/** Zone of a cell that can't be walked (water, cliffs, outside the playable area). */
export const NO_ZONE = -1;
/** Zone of the hub, the dry land in the middle of a sea. */
export const HUB_ZONE = 0;

/** A disc of land that joins the zones around it (the hub of a sea). */
export interface ZoneHub {
  x: number;
  z: number;
  radius: number;
}

/**
 * The hub of the world's sea (its middle), or null on a map without one: its whole island,
 * however far the shoreline noise pushes it out, so no scrap of it counts as a home's.
 */
export function zoneHubOf(world: SimWorld): ZoneHub | null {
  const { sea } = world.water;
  return sea ? { x: 0, z: 0, radius: sea.hubRadius + sea.shoreNoise + 1 } : null;
}

/**
 * The map's land cut into zones that only meet at the hub: on a sea map, each zone is a
 * home that is cut off from the others except through the middle. Static: only the ground
 * counts (water, slopes, the playable edge), never trees, rocks or buildings.
 */
export interface LandZones {
  /** The zone of every cell: `NO_ZONE`, `HUB_ZONE` or 1, 2, … */
  of: Int16Array;
  /** Cells in each zone, by its number (index 0: the hub). */
  sizes: readonly number[];
}

/**
 * Labels the land's zones: open ground within `hub` is the hub, and the rest is flood
 * filled (4-neighbours, in cell order, so the numbering is the same everywhere) with the
 * hub left out. Without a hub, every connected piece of land is a zone and the hub is empty.
 */
export function findLandZones(grid: NavGrid, hub: ZoneHub | null): LandZones {
  const { cols } = grid;
  const of = new Int16Array(grid.flags.length).fill(NO_ZONE);
  let hubSize = 0;
  for (let i = 0; i < of.length; i++) {
    if (!isOpenGroundCell(grid, i) || !hub) continue;
    const c = cellCenter(grid, i);
    if ((c.x - hub.x) ** 2 + (c.z - hub.z) ** 2 < hub.radius * hub.radius) {
      of[i] = HUB_ZONE;
      hubSize++;
    }
  }
  const sizes = [hubSize];

  const stack = new Int32Array(of.length);
  for (let start = 0; start < of.length; start++) {
    if (of[start] !== NO_ZONE || !isOpenGroundCell(grid, start)) continue;
    const zone = sizes.length;
    let size = 0;
    let top = 0;
    stack[top++] = start;
    of[start] = zone;
    const visit = (next: number) => {
      if (of[next] === NO_ZONE && isOpenGroundCell(grid, next)) {
        of[next] = zone;
        stack[top++] = next;
      }
    };
    while (top > 0) {
      const cell = stack[--top] as number;
      size++;
      const col = cell % cols;
      if (col > 0) visit(cell - 1);
      if (col < cols - 1) visit(cell + 1);
      if (cell >= cols) visit(cell - cols);
      if (cell + cols < of.length) visit(cell + cols);
    }
    sizes.push(size);
  }
  return { of, sizes };
}

/** Spacing of the cells sampled along a gate's line, in world units. */
const GATE_LINE_STEP = 2;

/**
 * A line across the middle of a neck. Every way between its home and the hub crosses it,
 * which path searches use to aim at the neck.
 */
export interface SeaGate {
  /** The middle of the neck. */
  at: Vec2;
  /** The neck's direction away from the hub, per axis. */
  sx: 1 | -1;
  sz: 1 | -1;
  /** How far the line lies from the map's center, along the neck. */
  along: number;
  /** Open-ground cells along the line, every `GATE_LINE_STEP`. */
  line: readonly number[];
}

/**
 * How the land of a sea map hangs together, for routes and fights across the water: its
 * zones, and for each home the neck that is its only way onto the hub. Static, derived
 * from the world like the nav grid; never part of `GameState`.
 */
export interface SeaRoutes {
  zones: LandZones;
  /** Each home zone's gate, by zone number. Zones without a neck (islets) have none. */
  gates: ReadonlyMap<number, SeaGate>;
}

/** Whether `p` lies on the home's side of the gate's line. */
export const beyondGate = (gate: SeaGate, p: Vec2): boolean =>
  (p.x * gate.sx + p.z * gate.sz) * Math.SQRT1_2 > gate.along;

/**
 * The sea routes of `world` (null on a map without a sea): a gate across the middle of
 * every neck, the necks running along the diagonals from the hub across the moat.
 */
export function findSeaRoutes(world: SimWorld, grid: NavGrid): SeaRoutes | null {
  const { sea } = world.water;
  if (!sea) return null;
  const zones = findLandZones(grid, zoneHubOf(world));
  const gates = new Map<number, SeaGate>();
  const along = (sea.hubRadius + sea.moatOuter) / 2;
  // Far enough across to reach past the neck's shores, however the noise moves them.
  const reach = sea.neckHalfWidth + sea.shoreNoise + 2;
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const) {
    const at = { x: sx * along * Math.SQRT1_2, z: sz * along * Math.SQRT1_2 };
    // The neck's home is the zone just beyond the moat along it.
    const beyond = (sea.moatOuter + sea.shoreNoise + 2) * Math.SQRT1_2;
    const home = zones.of[cellIndexAt(grid, sx * beyond, sz * beyond)] ?? NO_ZONE;
    if (home <= HUB_ZONE || gates.has(home)) continue;
    const line: number[] = [];
    for (let t = -reach; t <= reach; t += GATE_LINE_STEP) {
      // Across the neck: at right angles to (sx, sz).
      const cell = cellIndexAt(grid, at.x - sz * t * Math.SQRT1_2, at.z + sx * t * Math.SQRT1_2);
      if (isOpenGroundCell(grid, cell)) line.push(cell);
    }
    gates.set(home, { at, sx, sz, along, line });
  }
  return { zones, gates };
}

/** The land zone at a point: `NO_ZONE` on water, cliffs and outside the playable area. */
export const zoneAt = (routes: SeaRoutes, grid: NavGrid, p: Vec2): number =>
  routes.zones.of[cellIndexAt(grid, p.x, p.z)] ?? NO_ZONE;

/**
 * Across a sea, a lower bound of the cost of walking from any cell to `goal` for a way
 * that starts at `start`: a home's way to anywhere else crosses its neck's gate line, and
 * the way into a home (beyond its gate) crosses that home's line, so the bound goes
 * through the best point of each line on the way, by `cost` (a straight-line cost between
 * two cells). Exact to within the lines' sampling. Null when no sea lies between them
 * (same zone, a map without a sea, a zone without a neck): `cost` itself is the bound.
 */
export function seaEstimate(
  routes: SeaRoutes | null,
  grid: NavGrid,
  start: number,
  goal: number,
  cost: (a: number, b: number) => number,
): ((cell: number) => number) | null {
  if (!routes) return null;
  const zoneOf = (cell: number) => routes.zones.of[cell] ?? NO_ZONE;
  const from = zoneOf(start);
  const to = zoneOf(goal);
  if (from === to || from === NO_ZONE || to === NO_ZONE) return null;
  const exit = from === HUB_ZONE ? undefined : routes.gates.get(from);
  const home = to === HUB_ZONE ? undefined : routes.gates.get(to);
  if ((from !== HUB_ZONE && !exit) || (to !== HUB_ZONE && !home)) return null;

  const direct = (cell: number) => cost(cell, goal);
  /** Through the cheapest of `line`'s cells, each with what it still costs from there. */
  const through = (line: readonly number[], rest: readonly number[]) => (cell: number) => {
    let best = Infinity;
    for (let i = 0; i < line.length; i++) {
      best = Math.min(best, cost(cell, line[i] as number) + (rest[i] as number));
    }
    return best;
  };
  const behind = (gate: SeaGate, cell: number) =>
    zoneOf(cell) !== HUB_ZONE && beyondGate(gate, cellCenter(grid, cell));
  // Into the goal's home, if the goal lies beyond its gate, unless already there.
  const entry = home && behind(home, goal) ? home : undefined;
  const intoGoal = entry ? through(entry.line, entry.line.map(direct)) : direct;
  const toGoal = entry
    ? (cell: number) => (zoneOf(cell) === to && behind(entry, cell) ? direct(cell) : intoGoal(cell))
    : direct;
  if (!exit) return toGoal;
  // Out of the start's home first, while still in it beyond its gate.
  const outOfStart = through(exit.line, exit.line.map(toGoal));
  return (cell) => (zoneOf(cell) === from && behind(exit, cell) ? outOfStart(cell) : toGoal(cell));
}

/** Octile distance between two cells in world units: the shortest walk with nothing in it. */
function octileDistance(grid: NavGrid, a: number, b: number): number {
  const dx = Math.abs((a % grid.cols) - (b % grid.cols));
  const dz = Math.abs(Math.floor(a / grid.cols) - Math.floor(b / grid.cols));
  return NAV_RULES.cellSize * (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz));
}

/**
 * How much farther than the straight line (world units) it is at least to walk from `a`
 * to `b` because the sea lies between them: the way round through the necks and the hub.
 * 0 on a map without a sea and between two points on the same land (lakes don't count).
 */
export function seaDetour(routes: SeaRoutes | null, grid: NavGrid, a: Vec2, b: Vec2): number {
  if (!routes) return 0;
  const start = cellIndexAt(grid, a.x, a.z);
  const goal = cellIndexAt(grid, b.x, b.z);
  if (start < 0 || goal < 0) return 0;
  const cost = (p: number, q: number) => octileDistance(grid, p, q);
  const estimate = seaEstimate(routes, grid, start, goal, cost);
  return estimate ? Math.max(0, estimate(start) - cost(start, goal)) : 0;
}
