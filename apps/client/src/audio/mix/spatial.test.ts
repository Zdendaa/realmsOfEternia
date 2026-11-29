import { describe, expect, it } from 'vitest';
import { hearingRadius, place, SPATIAL_RULES, type Ear } from './spatial';

const ear: Ear = { x: 10, z: 10, distance: 35, rightX: 1, rightZ: 0 };

describe('place', () => {
  it('is full and centred where the player looks, silent past the hearing radius', () => {
    expect(place(ear, { x: 10, z: 10 })).toEqual({ gain: 1, pan: 0 });
    expect(place(ear, { x: 10, z: 10 + hearingRadius(35) })).toBeNull();
  });

  it('falls off with distance, without a jump at the full-strength edge or the end', () => {
    const radius = hearingRadius(35);
    const gains = [0.2, 0.25, 0.251, 0.5, 0.75, 0.999].map(
      (share) => place(ear, { x: 10, z: 10 + radius * share })?.gain ?? 0,
    );
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    expect(gains[2]).toBeGreaterThan(0.99);
    expect(gains.at(-1)).toBeLessThan(0.001);
  });

  it('hears farther, and each sound softer, zoomed out', () => {
    const out = { ...ear, distance: 120 };
    expect(hearingRadius(120)).toBeGreaterThan(hearingRadius(35));
    expect(place(out, { x: 10, z: 70 })).not.toBeNull();
    expect(place(ear, { x: 10, z: 70 })).toBeNull();
    expect(place(out, { x: 10, z: 10 })?.gain).toBeCloseTo(SPATIAL_RULES.minZoomGain, 2);
  });

  it('pans by the camera’s right, never all the way', () => {
    expect(place(ear, { x: 45, z: 10 })?.pan).toBeCloseTo(SPATIAL_RULES.maxPan);
    expect(place(ear, { x: -25, z: 10 })?.pan).toBeCloseTo(-SPATIAL_RULES.maxPan);
    // The camera turned a quarter: what was to the right is now ahead.
    const turned = { ...ear, rightX: 0, rightZ: 1 };
    expect(place(turned, { x: 30, z: 10 })?.pan).toBeCloseTo(0);
    expect(place(turned, { x: 10, z: 18 })?.pan).toBeGreaterThan(0);
  });
});
