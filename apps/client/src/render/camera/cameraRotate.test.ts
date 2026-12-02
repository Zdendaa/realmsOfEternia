import { describe, expect, it } from 'vitest';
import {
  createRotateDrag,
  DRAG_THRESHOLD,
  MAX_POLAR_ANGLE,
  MIN_POLAR_ANGLE,
  rotateOffset,
  startsRotation,
} from './cameraRotate';

const length = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);
const polar = (v: { x: number; y: number; z: number }) => Math.acos(v.y / length(v));

describe('which presses rotate the camera', () => {
  it('is the middle button and Alt + left, never the right button', () => {
    expect(startsRotation(1, false)).toBe(true);
    expect(startsRotation(0, true)).toBe(true);
    expect(startsRotation(0, false)).toBe(false);
    expect(startsRotation(2, false)).toBe(false);
    expect(startsRotation(2, true)).toBe(false);
  });
});

describe('rotation drag threshold', () => {
  it('ignores moves within the threshold, then reports movement since the last move', () => {
    const drag = createRotateDrag();
    drag.down(100, 100);
    expect(drag.move(100 + DRAG_THRESHOLD, 100)).toBeNull();
    expect(drag.move(103, 102)).toBeNull();
    expect(drag.dragging).toBe(false);
    // Crossing it starts the drag without a jump, then deltas follow.
    expect(drag.move(110, 100)).toBeNull();
    expect(drag.dragging).toBe(true);
    expect(drag.move(114, 97)).toEqual({ dx: 4, dy: -3 });
    expect(drag.move(114, 97)).toEqual({ dx: 0, dy: 0 });
  });

  it('does nothing without a press, and starts over after release', () => {
    const drag = createRotateDrag();
    expect(drag.move(50, 50)).toBeNull();
    drag.down(0, 0);
    drag.move(20, 0);
    drag.up();
    expect(drag.move(40, 0)).toBeNull();
    drag.down(40, 0);
    expect(drag.move(42, 0)).toBeNull();
  });
});

describe('rotateOffset', () => {
  const offset = { x: 0, y: 20, z: 20 };

  it('keeps the distance and does not move without a drag', () => {
    const same = rotateOffset(offset, 0, 0, 900);
    expect(same.x).toBeCloseTo(0);
    expect(same.y).toBeCloseTo(20);
    expect(same.z).toBeCloseTo(20);
    expect(length(rotateOffset(offset, 137, 52, 900))).toBeCloseTo(length(offset));
  });

  it('turns around the vertical axis at the default speed: a view-height drag is 144°', () => {
    const turned = rotateOffset(offset, 0, 900, 900);
    expect(turned.y).toBeGreaterThan(0); // (tilt is clamped, only checked below)
    const side = rotateOffset(offset, 900, 0, 900);
    expect(side.y).toBeCloseTo(offset.y); // a horizontal drag keeps the height
    const angle = (v: { x: number; z: number }) => Math.atan2(v.x, v.z);
    const turn = Math.abs(angle(side) - angle(offset));
    expect(turn).toBeCloseTo((144 * Math.PI) / 180, 5);
  });

  it('stays within the polar limits', () => {
    expect(polar(rotateOffset(offset, 0, 5000, 900))).toBeGreaterThanOrEqual(
      MIN_POLAR_ANGLE - 1e-9,
    );
    expect(polar(rotateOffset(offset, 0, -5000, 900))).toBeLessThanOrEqual(MAX_POLAR_ANGLE + 1e-9);
  });
});
