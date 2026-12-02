import { FOREST_PACK, type ForestModel } from '@roe/game-data';
import type { Decoration, MapDefinition } from '@roe/shared';
import { PLACEMENT_RULES } from '@roe/sim';
import { createTreeLooks } from './treeLooks';

/** One vertical cylinder of a pick shape: heights are above the node's ground point. */
export interface PickCylinder {
  radius: number;
  bottom: number;
  top: number;
}

/**
 * Where the mouse can hit a tree or rock: a few vertical cylinders around what is drawn
 * (trunk and crown, or the boulder), so a click anywhere on the model counts, not just
 * at its foot. Generous on purpose: a click should never miss what it looks at.
 */
export type PickShape = readonly PickCylinder[];

/** Pick radius beyond the blocking circle: the old ground-click margin around a trunk. */
const BASE_MARGIN = 0.4;
/** The crown is the upper part of a tree; the trunk cylinder covers the rest. */
const TRUNK_TOP = 0.45;
const CROWN_BOTTOM = 0.3;
/** The widest part of a crown is rounder than its bounding box: pick a bit inside it. */
const CROWN_FIT = 0.9;
/** Models sit slightly below ground (roots, boulders' lower half). */
const BELOW_GROUND = 0.5;

const blockRadius = (d: Decoration) =>
  (d.kind === 'tree' ? PLACEMENT_RULES.treeRadius : PLACEMENT_RULES.rockRadius) * d.scale;

/** Boulder model of a rock, by id (cosmetic, stable): the one `Rocks` draws it with. */
export const rockModelIndex = (rock: Decoration) =>
  (Math.imul(rock.id, 0x9e3779b1) >>> 16) % FOREST_PACK.rocks.length;

function treeShape(d: Decoration, model: ForestModel): PickShape {
  const size = model.scale * d.scale;
  const height = model.bounds.height * size;
  return [
    { radius: blockRadius(d) + BASE_MARGIN, bottom: -BELOW_GROUND, top: height * TRUNK_TOP },
    {
      radius: Math.max(model.bounds.halfWidth * size * CROWN_FIT, blockRadius(d)),
      bottom: height * CROWN_BOTTOM,
      top: height,
    },
  ];
}

function rockShape(d: Decoration, model: ForestModel): PickShape {
  const size = model.scale * d.scale;
  return [
    {
      radius: Math.max(model.bounds.halfWidth * size, blockRadius(d)) + BASE_MARGIN / 2,
      bottom: -BELOW_GROUND,
      top: model.bounds.height * size + BASE_MARGIN / 2,
    },
  ];
}

/** The pick shape of a tree or rock, from the model the client draws it with. */
export function createPickShapes(map: MapDefinition): (d: Decoration) => PickShape {
  const lookOf = createTreeLooks(map);
  return (d) => {
    if (d.kind === 'rock') return rockShape(d, FOREST_PACK.rocks[rockModelIndex(d)] as ForestModel);
    const look = lookOf(d);
    return treeShape(d, FOREST_PACK.trees[look.kind][look.variant] as ForestModel);
  };
}

const allModels: readonly ForestModel[] = [
  ...FOREST_PACK.trees.conifer,
  ...FOREST_PACK.trees.leafy,
  ...FOREST_PACK.rocks,
];

/** Largest height / width any pick shape can have (decoration scale ≤ 1): for index queries. */
export const MAX_PICK_HEIGHT = Math.max(...allModels.map((m) => m.bounds.height * m.scale));
export const MAX_PICK_RADIUS =
  Math.max(...allModels.map((m) => m.bounds.halfWidth * m.scale)) + BASE_MARGIN;
