import type { Vec2 } from '@roe/shared';

/** Where the player listens from: the ground the camera looks at, RTS style. */
export interface Ear {
  /** The ground point in the middle of the view. */
  x: number;
  z: number;
  /** The camera's distance from it (how far it is zoomed out). */
  distance: number;
  /** The camera's right direction on the ground (unit length). */
  rightX: number;
  rightZ: number;
}

export const SPATIAL_RULES = {
  /** Zoomed out, a wider area is heard: this much, plus this share of the distance. */
  radiusBase: 20,
  radiusPerDistance: 0.9,
  /** Within this share of the radius, a sound is at full strength. */
  fullShare: 0.25,
  /** Up to this camera distance nothing is quieter for the zoom; beyond, softer, */
  nearDistance: 35,
  /** but never below this. */
  minZoomGain: 0.55,
  /** Never hard left or hard right. */
  maxPan: 0.7,
  /** At this share of the radius to the side, the pan is at its most. */
  panShare: 0.6,
  /** Quieter than this (about −40 dB) isn't played. */
  minGain: 0.01,
} as const;

export const hearingRadius = (distance: number) =>
  SPATIAL_RULES.radiusBase + SPATIAL_RULES.radiusPerDistance * distance;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** How loud and where between the speakers a sound at `at` is; null out of earshot. */
export function place(ear: Ear, at: Vec2): { gain: number; pan: number } | null {
  const dx = at.x - ear.x;
  const dz = at.z - ear.z;
  const away = Math.hypot(dx, dz);
  const radius = hearingRadius(ear.distance);
  if (away >= radius) return null;
  const full = radius * SPATIAL_RULES.fullShare;
  // Falls smoothly from full strength to silence at the edge.
  const near = away <= full ? 1 : (1 - (away - full) / (radius - full)) ** 2;
  const zoom = clamp(
    Math.sqrt(SPATIAL_RULES.nearDistance / Math.max(1, ear.distance)),
    SPATIAL_RULES.minZoomGain,
    1,
  );
  const side = dx * ear.rightX + dz * ear.rightZ;
  const pan = clamp(side / (radius * SPATIAL_RULES.panShare), -1, 1) * SPATIAL_RULES.maxPan;
  return { gain: near * zoom, pan };
}
