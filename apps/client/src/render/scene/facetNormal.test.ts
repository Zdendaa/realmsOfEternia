import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { FACET_SIZE, facetNormalAt } from './terrainGeometry';

const plane = (a: number, b: number) => ({ getHeightAt: (x: number, z: number) => a * x + b * z });

describe('facetNormalAt', () => {
  it('points straight up on flat ground', () => {
    const n = facetNormalAt(plane(0, 0), 3.2, -7.9, new Vector3());
    expect(n.x).toBeCloseTo(0);
    expect(n.y).toBeCloseTo(1);
    expect(n.z).toBeCloseTo(0);
  });

  it('gives the plane normal in both triangles of a cell, also at negative coordinates', () => {
    // Plane y = 0.3x - 0.2z → normal ∝ (-0.3, 1, 0.2).
    const expected = new Vector3(-0.3, 1, 0.2).normalize();
    const lower = 0.25 * FACET_SIZE;
    const upper = 0.75 * FACET_SIZE;
    for (const [x, z] of [
      [lower, lower],
      [upper, upper],
      [-FACET_SIZE + lower, -FACET_SIZE + upper],
    ] as const) {
      const n = facetNormalAt(plane(0.3, -0.2), x, z, new Vector3());
      expect(n.distanceTo(expected)).toBeLessThan(1e-6);
    }
  });

  it('is constant within a facet and changes between facets on curved ground', () => {
    const bowl = { getHeightAt: (x: number, z: number) => 0.05 * (x * x + z * z) };
    const a = facetNormalAt(bowl, 0.5, 0.5, new Vector3());
    const b = facetNormalAt(bowl, 1.5, 1.2, new Vector3());
    const c = facetNormalAt(bowl, FACET_SIZE * 3 + 0.5, 0.5, new Vector3());
    expect(a.distanceTo(b)).toBeLessThan(1e-9);
    expect(a.distanceTo(c)).toBeGreaterThan(0.1);
  });
});
