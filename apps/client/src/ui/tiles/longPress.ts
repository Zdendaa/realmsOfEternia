import type { PointerEvent } from 'react';
import { LONG_PRESS_MS, TOUCH_SLOP } from '../../input/touch/gestures';

/**
 * A long press on an element of the HUD (a finger can't hover). The click that follows
 * the lift is swallowed, so looking something up never does it.
 */
export function createLongPress(open: (element: Element) => void) {
  let timer = 0;
  let from = { x: 0, y: 0 };
  let fired = false;
  const cancel = () => window.clearTimeout(timer);
  return {
    onPointerDown(event: PointerEvent) {
      fired = false;
      if (event.pointerType === 'mouse') return;
      cancel();
      from = { x: event.clientX, y: event.clientY };
      const element = event.currentTarget;
      timer = window.setTimeout(() => {
        fired = true;
        open(element);
      }, LONG_PRESS_MS);
    },
    /** A finger that scrolls isn't pressing. */
    onPointerMove(event: PointerEvent) {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > TOUCH_SLOP) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClickCapture(event: { preventDefault: () => void; stopPropagation: () => void }) {
      if (!fired) return;
      fired = false;
      event.preventDefault();
      event.stopPropagation();
    },
    cancel,
  };
}
