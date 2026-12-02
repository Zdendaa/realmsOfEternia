import {
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  type SettlementLayout,
} from '@roe/game-data';
import type { Decoration, MapDefinition } from '@roe/shared';
import { createMatch } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { createPickShapes, MAX_PICK_HEIGHT, MAX_PICK_RADIUS } from '../world/resourceShapes';
import { pickResource, rayHitsCylinder, type RayLike } from './resourcePick';

/** A ray from `from` through `through`. */
function rayThrough(from: [number, number, number], through: [number, number, number]): RayLike {
  const d = [through[0] - from[0], through[1] - from[1], through[2] - from[2]] as const;
  const length = Math.hypot(...d);
  return {
    origin: { x: from[0], y: from[1], z: from[2] },
    direction: { x: d[0] / length, y: d[1] / length, z: d[2] / length },
  };
}

describe('ray vs vertical cylinder', () => {
  const cylinder = [0, 0, 1, 0, 5] as const;

  it('hits the side, the top and a ray starting inside', () => {
    expect(rayHitsCylinder(rayThrough([10, 3, 0], [0, 3, 0]), ...cylinder)).toBeCloseTo(9);
    expect(rayHitsCylinder(rayThrough([0.5, 20, 0], [0.5, 0, 0]), ...cylinder)).toBeCloseTo(15);
    expect(rayHitsCylinder(rayThrough([0, 2, 0], [10, 2, 0]), ...cylinder)).toBe(0);
  });

  it('misses beside, above, below and behind', () => {
    expect(rayHitsCylinder(rayThrough([10, 3, 2], [0, 3, 2]), ...cylinder)).toBeNull();
    expect(rayHitsCylinder(rayThrough([10, 6, 0], [0, 6, 0]), ...cylinder)).toBeNull();
    expect(rayHitsCylinder(rayThrough([10, -1, 0], [0, -1, 0]), ...cylinder)).toBeNull();
    expect(rayHitsCylinder(rayThrough([-10, 3, 0], [-20, 3, 0]), ...cylinder)).toBeNull();
  });
});

/** A solo match's world on `map`. */
const worldOf = (map: MapDefinition, settlement: SettlementLayout) =>
  createMatch(map, settlement, {
    seed: 1,
    seats: [{ player: 'local', slot: 0, team: 1, color: 'blue', controller: { kind: 'human' } }],
  }).world;

describe.each([
  ['prototype', PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT],
  ['skirmish', SKIRMISH_MAP, SKIRMISH_SETTLEMENT],
] as const)('picking trees and rocks on the %s map', (_name, map, settlement) => {
  const world = worldOf(map, settlement);
  const shapeOf = createPickShapes(map);
  const flat = () => 0;
  // A typical game camera: ~45° down, 30 units away, looking along +x/+z.
  const camera = (x: number, z: number): [number, number, number] => [x - 14, 22, z - 14];

  it('hits a tree or rock from the camera at any point of its drawn model', () => {
    const nodes = world.decorations.filter((d) => d.x * d.x < 80 * 80).slice(0, 400);
    expect(nodes.length).toBeGreaterThan(100);
    let tested = 0;
    for (const node of nodes) {
      const shape = shapeOf(node);
      for (const part of shape) {
        // The middle of each cylinder: trunk, crown or the whole boulder.
        const y = (part.bottom + part.top) / 2;
        const candidates = world.obstacleIndex.query({
          minX: node.x - 40,
          maxX: node.x + 40,
          minZ: node.z - 40,
          maxZ: node.z + 40,
        });
        const hit = pickResource(
          rayThrough(camera(node.x, node.z), [node.x, y, node.z]),
          candidates,
          shapeOf,
          flat,
        );
        // Something in front may be hit first, but the click always lands on a resource.
        expect(hit).not.toBeNull();
        tested++;
      }
    }
    expect(tested).toBeGreaterThan(200);
  });

  it('hits the tree drawn under the pointer, not the ground behind it', () => {
    const tree = world.decorations.find((d: Decoration) => d.kind === 'tree') as Decoration;
    const crown = (shapeOf(tree)[1] as { top: number; bottom: number }).top * 0.8;
    const ray = rayThrough(camera(tree.x, tree.z), [tree.x, crown, tree.z]);
    // The same ray reaches the ground well behind the tree: the old ground-point test missed.
    const groundT = -ray.origin.y / ray.direction.y;
    const behind = Math.hypot(
      ray.origin.x + ray.direction.x * groundT - tree.x,
      ray.origin.z + ray.direction.z * groundT - tree.z,
    );
    expect(behind).toBeGreaterThan(2);
    expect(pickResource(ray, [tree], shapeOf, flat)).toBe(tree);
  });

  it('skips felled trees', () => {
    const tree = world.decorations.find((d) => d.kind === 'tree') as Decoration;
    const ray = rayThrough(camera(tree.x, tree.z), [tree.x, 0.5, tree.z]);
    expect(pickResource(ray, [tree], shapeOf, flat, () => true)).toBeNull();
  });

  it('keeps pick shapes within the bounds used to query candidates', () => {
    for (const d of world.decorations.slice(0, 500)) {
      for (const part of shapeOf(d)) {
        expect(part.top).toBeLessThanOrEqual(MAX_PICK_HEIGHT + 1);
        expect(part.radius).toBeLessThanOrEqual(MAX_PICK_RADIUS + 0.01);
      }
    }
  });
});
