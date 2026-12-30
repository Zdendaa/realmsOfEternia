import type { EntityId } from '@roe/shared';

export const DOUBLE_CLICK_MS = 400;
/** How far (px) the second click of a double click may be from the first. */
export const DOUBLE_CLICK_REACH = 8;

export interface Click {
  x: number;
  y: number;
  time: number;
  /** The own unit under the pointer. */
  unitId: EntityId | null;
  /** Shift, Ctrl or Cmd held: such a click is never half of a double click. */
  modified: boolean;
}

/**
 * Tells whether a left click completes a double click on a unit: two plain clicks on own
 * units, quick and close. Anything else in between (a box, an order) should `reset` it.
 */
export function createDoubleClick() {
  let last: Click | null = null;
  return {
    click(click: Click): boolean {
      const first = last;
      const counts = click.unitId !== null && !click.modified;
      const double =
        counts &&
        first !== null &&
        click.time - first.time <= DOUBLE_CLICK_MS &&
        Math.hypot(click.x - first.x, click.y - first.y) <= DOUBLE_CLICK_REACH;
      // A third click starts over.
      last = counts && !double ? click : null;
      return double;
    },
    reset() {
      last = null;
    },
  };
}
