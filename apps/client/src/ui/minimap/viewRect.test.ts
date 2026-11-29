import type { Vec2 } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { viewRectangle } from './viewRect';

/** A camera looking north (-Z): far edge wider than the near one. */
const north = (farZ: number, farHalf: number): Vec2[] => [
  { x: -farHalf, z: farZ },
  { x: farHalf, z: farZ },
  { x: 20, z: 15 },
  { x: -20, z: 15 },
];

const turn = ({ x, z }: Vec2, angle: number): Vec2 => ({
  x: x * Math.cos(angle) - z * Math.sin(angle),
  z: x * Math.sin(angle) + z * Math.cos(angle),
});

const side = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.z - a.z);

describe('minimap view rectangle', () => {
  it('has right angles, the middle width and the reach of the view', () => {
    const [a, b, c, d] = viewRectangle(north(-35, 60)) as [Vec2, Vec2, Vec2, Vec2];
    expect(side(a, b)).toBeCloseTo((2 * 120 * 40) / 160);
    expect(side(b, c)).toBeCloseTo(50);
    expect(side(c, d)).toBeCloseTo(side(a, b));
    expect((b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)).toBeCloseTo(0);
    // Upright when the camera looks north, its near edge where the screen's is.
    expect([a.z, b.z, c.z, d.z].map(Math.round)).toEqual([-35, -35, 15, 15]);
    expect(a.x).toBeLessThan(b.x);
  });

  it('turns with the camera', () => {
    const angle = 0.8;
    const turned = viewRectangle(north(-35, 60).map((p) => turn(p, angle)));
    viewRectangle(north(-35, 60))
      .map((p) => turn(p, angle))
      .forEach((expected, i) => {
        expect(turned[i]?.x).toBeCloseTo(expected.x);
        expect(turned[i]?.z).toBeCloseTo(expected.z);
      });
  });

  it('stays no deeper than wide when the far edge runs toward the horizon', () => {
    const [a, b, c] = viewRectangle(north(-385, 400)) as [Vec2, Vec2, Vec2];
    expect(side(b, c)).toBeCloseTo(side(a, b));
  });
});
