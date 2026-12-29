import { expect, it } from 'vitest';
import { turnOffset, zoomOffset } from './touchCamera';

it('turns toward screen right for a positive angle (fingers twisting clockwise)', () => {
  const turned = turnOffset({ x: 0, y: 5, z: 10 }, Math.PI / 2);
  expect(turned.x).toBeCloseTo(10);
  expect(turned.y).toBe(5);
  expect(turned.z).toBeCloseTo(0);
});

it('zooms in when the fingers spread, within the limits', () => {
  expect(zoomOffset({ x: 0, y: 0, z: 40 }, 2, 15, 120).z).toBeCloseTo(20);
  expect(zoomOffset({ x: 0, y: 0, z: 40 }, 10, 15, 120).z).toBeCloseTo(15);
  expect(zoomOffset({ x: 0, y: 0, z: 40 }, 0.1, 15, 120).z).toBeCloseTo(120);
});
