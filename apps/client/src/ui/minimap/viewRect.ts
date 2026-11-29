import type { Vec2 } from '@roe/shared';

const middle = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
const length = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.z - a.z);

/**
 * The ground on screen as a plain rectangle, turned with the camera. The camera really
 * sees a trapezoid (corners given as top left, top right, bottom right, bottom left):
 * the rectangle is as wide as it is across the middle of the screen, starts at its near
 * edge and reaches to its far edge, but no deeper than it is wide (tilted low, the far
 * edge runs off toward the horizon).
 */
export function viewRectangle(corners: readonly Vec2[]): Vec2[] {
  const [farLeft, farRight, nearRight, nearLeft] = corners as [Vec2, Vec2, Vec2, Vec2];
  const farWidth = length(farLeft, farRight);
  const nearWidth = length(nearLeft, nearRight);
  // The trapezoid's width where the screen's middle falls (where its diagonals cross).
  const width = (2 * farWidth * nearWidth) / (farWidth + nearWidth);
  const near = middle(nearLeft, nearRight);
  const far = middle(farLeft, farRight);
  const reach = length(near, far);
  const depth = Math.min(reach, width);
  const ahead = { x: (far.x - near.x) / reach, z: (far.z - near.z) / reach };
  // Toward the screen's right.
  const right = { x: -ahead.z, z: ahead.x };
  const at = (forward: number, aside: number): Vec2 => ({
    x: near.x + ahead.x * forward + right.x * aside,
    z: near.z + ahead.z * forward + right.z * aside,
  });
  return [at(depth, -width / 2), at(depth, width / 2), at(0, width / 2), at(0, -width / 2)];
}
