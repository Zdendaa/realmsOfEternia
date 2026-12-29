/**
 * Turns raw touch pointers into gestures. Pure: time comes in with the events, and the
 * caller runs the long-press timer (`longPress`). One finger taps, double-taps, holds and
 * drags; two fingers pan, pinch and twist.
 */

export interface TouchPoint {
  id: number;
  x: number;
  y: number;
  /** Milliseconds (the event's `timeStamp`). */
  time: number;
}

export type Gesture =
  /** The first finger went down. */
  | { type: 'press'; x: number; y: number }
  | { type: 'tap'; x: number; y: number; double: boolean }
  /** The finger stayed put long enough: a long press is armed. */
  | { type: 'hold'; x: number; y: number }
  | { type: 'dragStart'; x0: number; y0: number; x: number; y: number; held: boolean }
  | { type: 'drag'; fromX: number; fromY: number; x: number; y: number }
  | { type: 'dragEnd'; x: number; y: number }
  /** A held finger lifted without moving. */
  | { type: 'release'; x: number; y: number }
  /**
   * Two fingers moved: the middle between them went from (fromX, fromY) to (x, y), their
   * distance changed by `scale`, and they twisted by `angle` (radians, clockwise on screen).
   */
  | {
      type: 'pinch';
      fromX: number;
      fromY: number;
      x: number;
      y: number;
      scale: number;
      angle: number;
    }
  /** The one-finger gesture is off: a second finger came, or the system took the touch. */
  | { type: 'cancel' };

export const LONG_PRESS_MS = 350;
/** A finger that moves less than this (px) hasn't started to drag. */
export const TOUCH_SLOP = 10;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_REACH = 30;
/** Fingers must twist this far (radians) before the view turns, so a pinch doesn't. */
export const TWIST_DEADZONE = 0.12;
/** Below this distance (px) between two fingers, scale and angle are noise. */
const MIN_SPREAD = 20;

interface Finger {
  x: number;
  y: number;
}

interface Single {
  id: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  time: number;
  held: boolean;
  dragging: boolean;
}

const spread = (a: Finger, b: Finger) => Math.hypot(b.x - a.x, b.y - a.y);
const angleOf = (a: Finger, b: Finger) => Math.atan2(b.y - a.y, b.x - a.x);
/** The turn from one angle to another, the short way round. */
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createGestures() {
  const fingers = new Map<number, Finger>();
  let single: Single | null = null;
  /** The two fingers of a pinch, and how far they have twisted so far. */
  let pair: { ids: [number, number]; twisted: number } | null = null;
  let lastTap: { x: number; y: number; time: number } | null = null;

  const pairFingers = () => {
    const a = pair && fingers.get(pair.ids[0]);
    const b = pair && fingers.get(pair.ids[1]);
    return a && b ? ([a, b] as const) : null;
  };

  return {
    /** `first`: the system knows of no other finger down, so any still counted are lost. */
    down({ id, x, y, time }: TouchPoint, first = false): Gesture[] {
      const lost: Gesture[] = [];
      if (first && fingers.size > 0) {
        if (single) lost.push({ type: 'cancel' });
        fingers.clear();
        single = null;
        pair = null;
      }
      fingers.set(id, { x, y });
      if (fingers.size === 1) {
        single = { id, startX: x, startY: y, x, y, time, held: false, dragging: false };
        return [...lost, { type: 'press', x, y }];
      }
      if (fingers.size === 2) {
        const [first] = fingers.keys();
        pair = { ids: [first as number, id], twisted: 0 };
        lastTap = null;
        const cancelled = single !== null;
        single = null;
        return cancelled ? [{ type: 'cancel' }] : [];
      }
      return [];
    },

    move({ id, x, y }: TouchPoint): Gesture[] {
      const finger = fingers.get(id);
      if (!finger) return [];
      const before = pair?.ids.includes(id) ? pairFingers()?.map((f) => ({ ...f })) : null;
      finger.x = x;
      finger.y = y;
      if (pair && before) {
        const after = pairFingers();
        if (!after) return [];
        const [a0, b0] = before as [Finger, Finger];
        const [a, b] = after;
        const steady = spread(a0, b0) >= MIN_SPREAD && spread(a, b) >= MIN_SPREAD;
        let angle = steady ? turn(angleOf(a0, b0), angleOf(a, b)) : 0;
        pair.twisted += angle;
        if (Math.abs(pair.twisted) < TWIST_DEADZONE) angle = 0;
        return [
          {
            type: 'pinch',
            fromX: (a0.x + b0.x) / 2,
            fromY: (a0.y + b0.y) / 2,
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            scale: steady ? spread(a, b) / spread(a0, b0) : 1,
            angle,
          },
        ];
      }
      if (single?.id !== id) return [];
      const from = { x: single.x, y: single.y };
      single.x = x;
      single.y = y;
      if (single.dragging) return [{ type: 'drag', fromX: from.x, fromY: from.y, x, y }];
      if (Math.hypot(x - single.startX, y - single.startY) <= TOUCH_SLOP) return [];
      single.dragging = true;
      const { startX: x0, startY: y0, held } = single;
      return [{ type: 'dragStart', x0, y0, x, y, held }];
    },

    up({ id, x, y, time }: TouchPoint): Gesture[] {
      if (!fingers.delete(id)) return [];
      // After a pinch the finger that stays down does nothing until all are lifted.
      if (pair?.ids.includes(id)) pair = null;
      if (single?.id !== id) return [];
      const press = single;
      single = null;
      if (press.dragging) return [{ type: 'dragEnd', x, y }];
      if (press.held || time - press.time >= LONG_PRESS_MS) return [{ type: 'release', x, y }];
      const double =
        lastTap !== null &&
        time - lastTap.time <= DOUBLE_TAP_MS &&
        Math.hypot(x - lastTap.x, y - lastTap.y) <= DOUBLE_TAP_REACH;
      lastTap = double ? null : { x, y, time };
      return [{ type: 'tap', x, y, double }];
    },

    /** The long-press timer of the first finger ran out. */
    longPress(id: number): Gesture[] {
      if (single?.id !== id || single.dragging || single.held) return [];
      single.held = true;
      return [{ type: 'hold', x: single.x, y: single.y }];
    },

    /** `pointercancel`, or the page losing the fingers. */
    cancel(): Gesture[] {
      const active = single !== null;
      fingers.clear();
      single = null;
      pair = null;
      lastTap = null;
      return active ? [{ type: 'cancel' }] : [];
    },
  };
}
