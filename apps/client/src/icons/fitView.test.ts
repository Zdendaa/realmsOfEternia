import { describe, expect, it } from 'vitest';
import { fitView, FULL_VIEW, pictureBounds } from './fitView';

describe('icon framing', () => {
  it('finds what a picture shows', () => {
    const data = new Uint8ClampedArray(10 * 10 * 4);
    for (const [x, y] of [
      [2, 5],
      [4, 7],
    ] as const) {
      data[(y * 10 + x) * 4 + 3] = 255;
    }
    expect(pictureBounds(data, 10)).toEqual({ minX: 2, maxX: 4, minY: 5, maxY: 7 });
    expect(pictureBounds(new Uint8ClampedArray(400), 10)).toBeNull();
  });

  it('closes in on it: centered, square and filling the picture', () => {
    // The top right quarter of a 20 × 20 view.
    const view = fitView(FULL_VIEW(10), { minX: 50, maxX: 99, minY: 0, maxY: 49 }, 100);
    expect((view.left + view.right) / 2).toBeCloseTo(5);
    expect((view.top + view.bottom) / 2).toBeCloseTo(5);
    expect(view.right - view.left).toBeCloseTo(view.top - view.bottom);
    expect(view.right - view.left).toBeGreaterThan(10);
    expect(view.right - view.left).toBeLessThan(11);
  });
});
