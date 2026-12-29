/**
 * The box-selection rectangle and the long-press ring. Moving with the pointer is a
 * per-frame change, so they are drawn by updating a DOM element's style directly instead
 * of through React state.
 */
let element: HTMLDivElement | null = null;
let ringElement: HTMLDivElement | null = null;

export const dragBox = {
  attach(el: HTMLDivElement | null) {
    element = el;
  },
  attachRing(el: HTMLDivElement | null) {
    ringElement = el;
  },
  show(x1: number, y1: number, x2: number, y2: number) {
    if (!element) return;
    element.style.display = 'block';
    element.style.left = `${Math.min(x1, x2)}px`;
    element.style.top = `${Math.min(y1, y2)}px`;
    element.style.width = `${Math.abs(x2 - x1)}px`;
    element.style.height = `${Math.abs(y2 - y1)}px`;
  },
  hide() {
    if (element) element.style.display = 'none';
  },
  /** A long press is armed at (x, y); null hides the ring. */
  ring(x: number | null, y = 0) {
    if (!ringElement) return;
    ringElement.style.display = x === null ? 'none' : 'block';
    if (x === null) return;
    ringElement.style.left = `${x}px`;
    ringElement.style.top = `${y}px`;
  },
};
