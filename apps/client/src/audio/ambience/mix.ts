import type { AmbienceDefinition, AmbienceLayer } from '@roe/game-data';
import { lakeDistance, seaDistance, type Vec2, type WaterMap } from '@roe/shared';

/**
 * How much of each ambience layer is heard from a spot. Pure: what stands on the ground
 * is passed in.
 */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** 0 at `from`, 1 at `to` (either may be the larger), eased at both ends. */
const ramp = (value: number, from: number, to: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How much stands around `focus`: 1 for each thing right there, down to 0 at `radius`. */
export function weightAround(things: Iterable<Vec2>, focus: Vec2, radius: number): number {
  let sum = 0;
  for (const thing of things) {
    const squared = ((thing.x - focus.x) ** 2 + (thing.z - focus.z) ** 2) / radius ** 2;
    if (squared < 1) sum += 1 - squared;
  }
  return sum;
}

/** About how far `at` is from the nearest shore of a lake or the sea; 0 or less on the water. */
export function shoreDistance({ lakes, sea }: Pick<WaterMap, 'lakes' | 'sea'>, at: Vec2): number {
  let nearest = sea ? -seaDistance(sea, at.x, at.z) : Infinity;
  for (const lake of lakes) {
    nearest = Math.min(nearest, (lakeDistance(lake, at.x, at.z) - 1) * lake.radius);
  }
  return nearest;
}

export interface AmbienceScene {
  /** `weightAround` of the standing trees. */
  trees: number;
  /** `shoreDistance`. */
  shore: number;
  /** `weightAround` of the player's own buildings. */
  buildings: number;
  /** `weightAround` of the fliers the listener may know of. */
  fliers: number;
  /** `caveGloom` at the focus; 0 on a map without a cave. */
  gloom: number;
  /** The camera's distance from its focus. */
  distance: number;
}

/** Each layer's level, 0–1. */
export function ambienceMix(
  scene: AmbienceScene,
  rules: AmbienceDefinition,
): Record<AmbienceLayer, number> {
  const { zoom } = rules;
  const close = 1 - (1 - zoom.farLevel) * ramp(scene.distance, zoom.near, zoom.far);
  return {
    meadow: 1,
    forest: close * ramp(scene.trees, rules.trees.from, rules.trees.full),
    water: close * ramp(scene.shore, rules.shore.silent, rules.shore.full),
    village: close * ramp(scene.buildings, rules.buildings.from, rules.buildings.full),
    wings: close * ramp(scene.fliers, rules.fliers.from, rules.fliers.full),
    cave: close * ramp(scene.gloom, rules.gloom.from, rules.gloom.full),
  };
}
