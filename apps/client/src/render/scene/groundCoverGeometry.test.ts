import { describe, expect, it } from 'vitest';
import { createFlowerGeometry } from './groundCoverGeometry';

describe('createFlowerGeometry', () => {
  const geometry = createFlowerGeometry();
  const position = geometry.getAttribute('position');
  const stem = geometry.getAttribute('aStem');
  const vertices = Array.from({ length: position.count }, (_, i) => ({
    x: position.getX(i),
    y: position.getY(i),
    z: position.getZ(i),
    stem: stem.getX(i) === 1,
  }));

  it('marks every vertex as stem or blossom', () => {
    expect(stem.count).toBe(position.count);
  });

  it('roots stems and leaves slightly below the ground', () => {
    const lowest = Math.min(...vertices.filter((v) => v.stem).map((v) => v.y));
    expect(lowest).toBeLessThan(0);
  });

  it('connects every blossom to the ground', () => {
    const same = (a: (typeof vertices)[number], b: (typeof vertices)[number]) =>
      Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-4;
    // A stem's tip is its highest point; leaves stay low.
    const tips = vertices.filter((v) => v.stem && v.y > 0.2);
    const distinctTips = tips.filter((t, i) => tips.findIndex((o) => same(o, t)) === i);
    expect(distinctTips).toHaveLength(6);
    const blossoms = vertices.filter((v) => !v.stem);
    for (const tip of distinctTips) expect(blossoms.some((b) => same(b, tip))).toBe(true);
  });
});
