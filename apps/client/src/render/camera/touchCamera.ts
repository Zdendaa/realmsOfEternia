import type { Vec3Like } from './cameraRotate';

/** The camera's offset from its focus point after turning it around the vertical axis. */
export function turnOffset(offset: Vec3Like, angle: number): Vec3Like {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: offset.x * cos + offset.z * sin,
    y: offset.y,
    z: offset.z * cos - offset.x * sin,
  };
}

/** The offset after a pinch that spread the fingers by `scale`, within the zoom limits. */
export function zoomOffset(offset: Vec3Like, scale: number, min: number, max: number): Vec3Like {
  const distance = Math.hypot(offset.x, offset.y, offset.z);
  if (distance === 0 || scale <= 0) return offset;
  const factor = Math.max(min, Math.min(max, distance / scale)) / distance;
  return { x: offset.x * factor, y: offset.y * factor, z: offset.z * factor };
}
