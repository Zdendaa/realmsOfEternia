/** What an orthographic camera sees, in world units around its axis. */
export interface View {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Pixel edges of what a picture shows (inclusive). */
export interface PictureBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Free space around the subject, as a share of the picture. */
const MARGIN = 0.03;
/** Pixels fainter than this are nothing. */
const MIN_ALPHA = 24;

export const FULL_VIEW = (reach: number): View => ({
  left: -reach,
  right: reach,
  top: reach,
  bottom: -reach,
});

/** Where a square RGBA picture isn't transparent; null when it is empty. */
export function pictureBounds(data: Uint8ClampedArray, size: number): PictureBounds | null {
  const bounds = { minX: size, maxX: -1, minY: size, maxY: -1 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((data[(y * size + x) * 4 + 3] ?? 0) < MIN_ALPHA) continue;
      bounds.minX = Math.min(bounds.minX, x);
      bounds.maxX = Math.max(bounds.maxX, x);
      bounds.minY = Math.min(bounds.minY, y);
      bounds.maxY = Math.max(bounds.maxY, y);
    }
  }
  return bounds.maxX < 0 ? null : bounds;
}

/** The square view that fills the picture with what `bounds` (seen in `view`) encloses. */
export function fitView(view: View, bounds: PictureBounds, size: number): View {
  const unit = (view.right - view.left) / size;
  const centerX = view.left + ((bounds.minX + bounds.maxX + 1) / 2) * unit;
  const centerY = view.top - ((bounds.minY + bounds.maxY + 1) / 2) * unit;
  const extent = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) + 1;
  const half = (extent * unit) / 2 / (1 - 2 * MARGIN);
  return {
    left: centerX - half,
    right: centerX + half,
    top: centerY + half,
    bottom: centerY - half,
  };
}
