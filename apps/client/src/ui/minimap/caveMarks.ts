import type { Cave } from '@roe/shared';
import type { MinimapTransform } from './transform';

/** Colors of the cave's marks: a warm amber for the ways in, red for the dragon. */
const WAY = '#e0a24a';
const LAIR = '#c8c0b0';
const DRAGON = '#e0483a';
const OUTLINE = '#0b0d0b';

/** What the minimap shows of the cave. */
export interface CaveMarks {
  /** Where each ramp reaches the open ground (map knowledge: always shown). */
  mouths: readonly { x: number; z: number }[];
  /** The dragon's lair, once its ground has been explored. */
  lair: { x: number; z: number } | null;
  /** The dragon, while it is out and in sight. */
  dragon: { x: number; z: number } | null;
}

/** The mouths of a cave's entrances, for the minimap. */
export const mouthsOf = (cave: Cave) =>
  cave.ways.map((way) => ({ x: way.ux * cave.mouthDistance, z: way.uz * cave.mouthDistance }));

/** A triangle pointing up with a dark outline. */
function marker(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
  pixelRatio: number,
) {
  context.beginPath();
  context.moveTo(x, y - size);
  context.lineTo(x + size * 0.9, y + size * 0.7);
  context.lineTo(x - size * 0.9, y + size * 0.7);
  context.closePath();
  context.lineWidth = 1.5 * pixelRatio;
  context.strokeStyle = OUTLINE;
  context.stroke();
  context.fillStyle = fill;
  context.fill();
}

/**
 * The cave on the minimap: a triangle at each way in, a pale skull-like ring over the lair
 * once explored, and a pulsing red mark on the dragon while it is out and seen.
 */
export function drawCaveMarks(
  context: CanvasRenderingContext2D,
  marks: CaveMarks,
  transform: MinimapTransform,
  pixelRatio: number,
  now: number,
): void {
  const size = 4 * pixelRatio;
  for (const mouth of marks.mouths) {
    marker(
      context,
      transform.toPixelX(mouth.x),
      transform.toPixelY(mouth.z),
      size,
      WAY,
      pixelRatio,
    );
  }
  if (marks.lair) {
    const x = transform.toPixelX(marks.lair.x);
    const y = transform.toPixelY(marks.lair.z);
    context.beginPath();
    context.arc(x, y, 3.2 * pixelRatio, 0, Math.PI * 2);
    context.lineWidth = 1.5 * pixelRatio;
    context.strokeStyle = OUTLINE;
    context.stroke();
    context.strokeStyle = LAIR;
    context.lineWidth = 0.9 * pixelRatio;
    context.stroke();
  }
  if (marks.dragon) {
    const x = transform.toPixelX(marks.dragon.x);
    const y = transform.toPixelY(marks.dragon.z);
    const pulse = 1 + 0.25 * Math.sin(now / 160);
    context.beginPath();
    context.arc(x, y, 5.5 * pixelRatio * pulse, 0, Math.PI * 2);
    context.lineWidth = 3 * pixelRatio;
    context.strokeStyle = OUTLINE;
    context.stroke();
    context.lineWidth = 1.6 * pixelRatio;
    context.strokeStyle = DRAGON;
    context.stroke();
    context.beginPath();
    context.arc(x, y, 2.2 * pixelRatio, 0, Math.PI * 2);
    context.fillStyle = DRAGON;
    context.fill();
  }
}
