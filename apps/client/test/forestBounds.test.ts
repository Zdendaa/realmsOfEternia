import { readFileSync } from 'node:fs';
import { FOREST_PACK } from '@roe/game-data';
import { describe, expect, it } from 'vitest';

describe('model bounds in the pack config', () => {
  it('match the meshes of the GLB files', () => {
    const models = [...FOREST_PACK.trees.conifer, ...FOREST_PACK.trees.leafy, ...FOREST_PACK.rocks];
    for (const model of models) {
      const file = readFileSync(`public/${model.modelPath}`);
      const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as {
        accessors: { min: [number, number, number]; max: [number, number, number] }[];
        meshes: { primitives: { attributes: { POSITION: number } }[] }[];
      };
      const index = json.meshes[0]?.primitives[0]?.attributes.POSITION ?? -1;
      const position = json.accessors[index];
      if (!position) throw new Error(`${model.modelPath} has no POSITION accessor`);
      const widest = Math.max(position.max[0] - position.min[0], position.max[2] - position.min[2]);
      expect(model.bounds.height).toBeCloseTo(position.max[1], 1);
      expect(model.bounds.halfWidth).toBeCloseTo(widest / 2, 1);
    }
  });
});
