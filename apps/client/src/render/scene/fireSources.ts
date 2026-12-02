import { BUILDINGS, isWall, type BuildingDefinition } from '@roe/game-data';
import type { BuildingInstance } from '@roe/sim';
import type { SmokeEmitter } from './SmokePuffs';

/**
 * Fire on damaged buildings (cosmetic, from the health the client already shows). Below
 * `smokeBelow` of its health a building smoulders (small flames, light smoke), below
 * `blazeBelow` it blazes (bigger fire in more places, dark smoke). Repaired above the
 * threshold, it stops.
 */
export const FIRE_RULES = {
  smokeBelow: 0.6,
  blazeBelow: 0.3,
  /** Burning buildings drawn at once: the ones nearest the camera's focus. */
  maxBuildings: 24,
} as const;

/** 0: fine, 1: smouldering, 2: blazing. */
export type FireLevel = 0 | 1 | 2;

/** How much `left` of `max` health burns. */
export function fireLevel(left: number, max: number): FireLevel {
  if (max <= 0) return 0;
  const share = left / max;
  if (share < FIRE_RULES.blazeBelow) return 2;
  return share < FIRE_RULES.smokeBelow ? 1 : 0;
}

/** Walls and gates don't catch fire: a breached line would be a row of fires. */
export const canBurn = (type: BuildingInstance['type']) => !isWall(type);

/** Rough height of a building's roof (what is picked by the mouse, too). */
export function roofHeight(type: BuildingInstance['type']): number {
  const { footprint, modelTiling }: BuildingDefinition = BUILDINGS[type];
  return modelTiling ? 0.6 : Math.max(footprint.w, footprint.d) * 0.8;
}

type Spot = readonly [x: number, y: number, z: number];

/** Spots on the roof, as shares of the footprint (x, z) and of the height (y). */
const FIRE_SPOTS: readonly Spot[] = [
  [0.1, 0.62, -0.15],
  [-0.28, 0.5, 0.22],
  [0.3, 0.45, 0.25],
];
/** Smoke rises from above the fires. */
const SMOKE_SPOTS: readonly Spot[] = [
  [0.05, 0.85, -0.1],
  [-0.2, 0.75, 0.2],
];

export interface FireSources {
  flames: SmokeEmitter[];
  smoke: SmokeEmitter[];
}

/**
 * Where a building at `groundY` burns: one fire and one plume when smouldering, three
 * fires and two plumes when blazing. Emitter ids are unique per building and spot.
 */
export function fireSources(
  building: BuildingInstance,
  level: FireLevel,
  groundY: number,
  out: FireSources,
): void {
  if (level === 0) return;
  const { w, d } = BUILDINGS[building.type].footprint;
  const height = roofHeight(building.type);
  // A well burns smaller than a hall (1 for a 4 × 4 footprint).
  const scale = Math.min(1.5, Math.max(0.55, Math.sqrt(w * d) / 4));
  const cos = Math.cos(building.rotation);
  const sin = Math.sin(building.rotation);
  const place = (spot: Spot, k: number): SmokeEmitter => {
    const dx = spot[0] * w;
    const dz = spot[2] * d;
    return {
      id: building.id * 8 + k,
      x: building.x + dx * cos + dz * sin,
      y: groundY + spot[1] * height,
      z: building.z - dx * sin + dz * cos,
      scale,
    };
  };
  const fires = level === 2 ? FIRE_SPOTS : FIRE_SPOTS.slice(0, 1);
  const plumes = level === 2 ? SMOKE_SPOTS : SMOKE_SPOTS.slice(0, 1);
  fires.forEach((spot, k) => out.flames.push(place(spot, k)));
  plumes.forEach((spot, k) => out.smoke.push(place(spot, 4 + k)));
}

/** The `max` entries nearest to `focus` (all of them when there are fewer). */
export function nearestTo<T extends { x: number; z: number }>(
  items: T[],
  focus: { x: number; z: number },
  max: number,
): T[] {
  if (items.length <= max) return items;
  const distance = (item: T) => (item.x - focus.x) ** 2 + (item.z - focus.z) ** 2;
  return items.sort((a, b) => distance(a) - distance(b)).slice(0, max);
}
