/** The look of a fight marker, shared by the 3D view and the minimap. */
export const FIGHT_COLOR = '#d8382a';
export const FIGHT_RING_COLOR = '#ff5240';
/** One pulse of a marker's ring. */
export const FIGHT_PULSE_MS = 1200;

/** Crossed swords on a red disc, centred at (x, y) with the given radius in pixels. */
export function drawFightBadge(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  context.save();
  context.translate(x, y);
  context.scale(radius / 16, radius / 16);
  context.beginPath();
  context.arc(0, 0, 14.5, 0, Math.PI * 2);
  context.fillStyle = FIGHT_COLOR;
  context.fill();
  context.lineWidth = 2.5;
  context.strokeStyle = '#1c0b08';
  context.stroke();
  context.lineCap = 'round';
  for (const side of [-1, 1]) {
    context.save();
    context.rotate((side * Math.PI) / 4);
    // Blade, crossguard, grip: pointing up before the turn.
    for (const [width, color, from, to] of [
      [3.4, '#fdf6e3', [0, -10.5], [0, 4.5]],
      [2.6, '#f4c95d', [-3.6, 4.5], [3.6, 4.5]],
      [2.6, '#f4c95d', [0, 5.5], [0, 9]],
    ] as const) {
      context.lineWidth = width;
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(from[0], from[1]);
      context.lineTo(to[0], to[1]);
      context.stroke();
    }
    context.restore();
  }
  context.restore();
}
