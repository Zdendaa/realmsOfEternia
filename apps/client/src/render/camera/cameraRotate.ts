/** A press that moves less than this (px) is not yet a drag. */
export const DRAG_THRESHOLD = 5;

/** Polar angle limits, measured from straight down (0) toward the horizon. */
export const MIN_POLAR_ANGLE = 0.2;
export const MAX_POLAR_ANGLE = 1.1;

/**
 * Dragging the height of the view turns the camera by 360° × this (tilt too): at 0.4,
 * 144° per view height.
 */
export const CAMERA_ROTATE_SPEED = 0.4;

/** Buttons that rotate the camera: the middle one, or the left one with Alt held (trackpads). */
export const startsRotation = (button: number, altKey: boolean): boolean =>
  button === 1 || (button === 0 && altKey);

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * The camera's offset from its focus point after a drag of (dx, dy) pixels on a view
 * `viewHeight` px tall: dragging right swings the view left around the focus, dragging
 * down tilts toward the horizon...up to the polar limits. The distance is kept.
 */
export function rotateOffset(
  offset: Vec3Like,
  dx: number,
  dy: number,
  viewHeight: number,
  speed = CAMERA_ROTATE_SPEED,
): Vec3Like {
  const radius = Math.hypot(offset.x, offset.y, offset.z);
  if (radius === 0 || viewHeight <= 0) return offset;
  const turn = (2 * Math.PI * speed) / viewHeight;
  const theta = Math.atan2(offset.x, offset.z) - dx * turn;
  const polar = Math.acos(Math.max(-1, Math.min(1, offset.y / radius)));
  const phi = Math.max(MIN_POLAR_ANGLE, Math.min(MAX_POLAR_ANGLE, polar - dy * turn));
  const flat = radius * Math.sin(phi);
  return { x: flat * Math.sin(theta), y: radius * Math.cos(phi), z: flat * Math.cos(theta) };
}

/**
 * Turns pointer moves into rotation deltas, but only once the pointer has left a small
 * circle around the press: a click or a hand tremor never moves the camera. After that,
 * each move reports the distance since the previous one.
 */
export function createRotateDrag(threshold = DRAG_THRESHOLD) {
  let start: { x: number; y: number } | null = null;
  let last = { x: 0, y: 0 };
  let active = false;
  return {
    get dragging() {
      return active;
    },
    down(x: number, y: number) {
      start = { x, y };
      last = { x, y };
      active = false;
    },
    /** The movement to rotate by for a move to (x, y), or null while below the threshold. */
    move(x: number, y: number): { dx: number; dy: number } | null {
      if (!start) return null;
      if (!active) {
        if (Math.hypot(x - start.x, y - start.y) <= threshold) return null;
        // The turn starts from here, not from the press: no jump when the threshold is crossed.
        active = true;
        last = { x, y };
        return null;
      }
      const delta = { dx: x - last.x, dy: y - last.y };
      last = { x, y };
      return delta;
    },
    up() {
      start = null;
      active = false;
    },
  };
}
