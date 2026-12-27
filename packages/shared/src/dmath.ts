/**
 * Maths that gives bit-identical results in every JavaScript engine.
 *
 * The language leaves `Math.sin`, `cos`, `atan2`, `hypot` and friends "implementation
 * approximated": browsers may differ in the last bit, and in a lockstep match one bit is
 * a desync. Only `+ - * /`, `sqrt`, `round`, `floor`, `abs` and the like are exact, so
 * everything here is built from those. The polynomials and their constants are from
 * fdlibm (Sun Microsystems, freely distributable). The simulation, the shared rules and
 * the map data must use these; a lint rule enforces it.
 */

/* eslint-disable no-loss-of-precision -- fdlibm's constants, digit for digit */

const TWO_OVER_PI = 6.36619772367581382433e-1;
/** π/2 in two parts: the first has 33 bits, so `n * PIO2_HIGH` is exact. */
const PIO2_HIGH = 1.57079632673412561417;
const PIO2_LOW = 6.07710050650619224932e-11;

/** sin(x + y) for |x| ≤ π/4, `y` being the rounding error of `x`. */
function kernelSin(x: number, y: number): number {
  const z = x * x;
  const w = z * z;
  const r =
    8.33333333332248946124e-3 +
    z * (-1.98412698298579493134e-4 + z * 2.75573137070700676789e-6) +
    z * w * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10);
  const v = z * x;
  return x - (z * (0.5 * y - v * r) - y - v * -1.66666666666666324348e-1);
}

/** cos(x + y) for |x| ≤ π/4. */
function kernelCos(x: number, y: number): number {
  const z = x * x;
  const w = z * z;
  const r =
    z *
      (4.16666666666666019037e-2 +
        z * (-1.38888888888741095749e-3 + z * 2.48015872894767294178e-5)) +
    w *
      w *
      (-2.75573143513906633035e-7 +
        z * (2.0875723212981748279e-9 + z * -1.13596475577881948265e-11));
  const half = 0.5 * z;
  const one = 1 - half;
  return one + (1 - one - half + (z * r - x * y));
}

/** sin(x + quarter · π/2): sine for 0, cosine for 1. Accurate for angles up to ~1e5. */
function wave(x: number, quarter: number): number {
  const n = Math.round(x * TWO_OVER_PI);
  const r = x - n * PIO2_HIGH;
  const tail = n * PIO2_LOW;
  const y0 = r - tail;
  const y1 = r - y0 - tail;
  switch ((n + quarter) & 3) {
    case 0:
      return kernelSin(y0, y1);
    case 1:
      return kernelCos(y0, y1);
    case 2:
      return -kernelSin(y0, y1);
    default:
      return -kernelCos(y0, y1);
  }
}

const ATAN_HIGH = [
  4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1,
  1.570796326794896558,
] as const;
const ATAN_LOW = [
  2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17,
  6.12323399573676603587e-17,
] as const;
const PI_LOW = 1.2246467991473531772e-16;

function atan(value: number): number {
  let x = Math.abs(value);
  let range: 0 | 1 | 2 | 3 | null = null;
  if (x >= 2.4375) {
    range = 3;
    x = -1 / x;
  } else if (x >= 1.1875) {
    range = 2;
    x = (x - 1.5) / (1 + 1.5 * x);
  } else if (x >= 0.6875) {
    range = 1;
    x = (x - 1) / (x + 1);
  } else if (x >= 0.4375) {
    range = 0;
    x = (2 * x - 1) / (2 + x);
  }
  const z = x * x;
  const w = z * z;
  const odd =
    z *
    (3.33333333333329318027e-1 +
      w *
        (1.42857142725034663711e-1 +
          w *
            (9.09088713343650656196e-2 +
              w *
                (6.66107313738753120669e-2 +
                  w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2)))));
  const even =
    w *
    (-1.99999999998764832476e-1 +
      w *
        (-1.1111110405462355788e-1 +
          w *
            (-7.69187620504482999495e-2 +
              w * (-5.83357013379057348645e-2 + w * -3.6531572744216915527e-2))));
  const angle =
    range === null
      ? x - x * (odd + even)
      : ATAN_HIGH[range] - (x * (odd + even) - ATAN_LOW[range] - x);
  return value < 0 ? -angle : angle;
}

/** The angle of (x, y), for finite arguments, with `Math.atan2`'s signs and zeros. */
function atan2(y: number, x: number): number {
  const down = y < 0 || Object.is(y, -0);
  const left = x < 0 || Object.is(x, -0);
  if (y === 0) return left ? (down ? -Math.PI : Math.PI) : y;
  if (x === 0) return down ? -Math.PI / 2 : Math.PI / 2;
  const angle = atan(Math.abs(y / x));
  if (!left) return down ? -angle : angle;
  return down ? angle - PI_LOW - Math.PI : Math.PI - (angle - PI_LOW);
}

export const dmath = {
  sin: (x: number) => wave(x, 0),
  cos: (x: number) => wave(x, 1),
  atan2,
  /** The length of (x, y). No overflow guard: the world's numbers are small. */
  hypot: (x: number, y: number) => Math.sqrt(x * x + y * y),
} as const;
