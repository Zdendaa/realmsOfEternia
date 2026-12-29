import { describe, expect, it } from 'vitest';
import { createGestures, LONG_PRESS_MS } from './gestures';

const at = (x: number, y: number, time = 0, id = 1) => ({ id, x, y, time });
const types = (list: { type: string }[]) => list.map((g) => g.type);

describe('one finger', () => {
  it('taps, even with a small tremor', () => {
    const g = createGestures();
    expect(types(g.down(at(100, 100)))).toEqual(['press']);
    expect(g.move(at(104, 103, 20))).toEqual([]);
    expect(g.up(at(104, 103, 80))).toEqual([{ type: 'tap', x: 104, y: 103, double: false }]);
  });

  it('double-taps only when quick and close', () => {
    const g = createGestures();
    const tap = (x: number, time: number) => {
      g.down(at(x, 100, time));
      return g.up(at(x, 100, time + 50))[0];
    };
    expect(tap(100, 0)).toMatchObject({ double: false });
    expect(tap(105, 150)).toMatchObject({ double: true });
    // A third tap starts over.
    expect(tap(105, 300)).toMatchObject({ double: false });
    expect(tap(300, 400)).toMatchObject({ double: false });
  });

  it('drags past the slop', () => {
    const g = createGestures();
    g.down(at(100, 100));
    expect(g.move(at(120, 100, 10))).toEqual([
      { type: 'dragStart', x0: 100, y0: 100, x: 120, y: 100, held: false },
    ]);
    expect(g.move(at(130, 105, 20))).toEqual([
      { type: 'drag', fromX: 120, fromY: 100, x: 130, y: 105 },
    ]);
    expect(types(g.up(at(130, 105, 30)))).toEqual(['dragEnd']);
  });

  it('holds, then drags as held or releases without a tap', () => {
    const g = createGestures();
    g.down(at(100, 100));
    expect(types(g.longPress(1))).toEqual(['hold']);
    expect(g.move(at(150, 150, 500))[0]).toMatchObject({ type: 'dragStart', held: true });
    g.up(at(150, 150, 600));
    g.down(at(10, 10, 1000));
    g.longPress(1);
    expect(types(g.up(at(10, 10, 1000 + LONG_PRESS_MS)))).toEqual(['release']);
  });

  it('ignores a late long-press timer while dragging', () => {
    const g = createGestures();
    g.down(at(0, 0));
    g.move(at(50, 0));
    expect(g.longPress(1)).toEqual([]);
  });
});

it('drops fingers that were never lifted, keeping the last tap', () => {
  const g = createGestures();
  g.down(at(10, 10, 0, 1), true);
  g.up(at(10, 10, 20, 1));
  g.down(at(10, 10, 100, 2), true);
  expect(g.up(at(10, 10, 120, 2))).toMatchObject([{ double: true }]);
  // Finger 3 is never lifted.
  g.down(at(50, 50, 500, 3), true);
  expect(types(g.down(at(60, 60, 900, 4), true))).toEqual(['cancel', 'press']);
});

describe('two fingers', () => {
  it('cancels the one-finger gesture, then pinches', () => {
    const g = createGestures();
    g.down(at(100, 100, 0, 1));
    expect(types(g.down(at(200, 100, 10, 2)))).toEqual(['cancel']);
    expect(g.move(at(300, 100, 20, 2))).toEqual([
      { type: 'pinch', fromX: 150, fromY: 100, x: 200, y: 100, scale: 2, angle: 0 },
    ]);
  });

  it('turns only past the dead zone, clockwise being positive', () => {
    const g = createGestures();
    g.down(at(0, 0, 0, 1));
    g.down(at(100, 0, 0, 2));
    expect(g.move(at(100, 5, 10, 2))[0]).toMatchObject({ angle: 0 });
    const [turned] = g.move(at(100, 40, 20, 2));
    expect(turned?.type === 'pinch' && turned.angle).toBeGreaterThan(0);
  });

  it('leaves the finger that stays down without effect, and never taps', () => {
    const g = createGestures();
    g.down(at(100, 100, 0, 1));
    g.down(at(200, 100, 0, 2));
    expect(g.up(at(200, 100, 20, 2))).toEqual([]);
    expect(g.move(at(300, 300, 30, 1))).toEqual([]);
    expect(g.up(at(300, 300, 40, 1))).toEqual([]);
    expect(types(g.down(at(5, 5, 50, 3)))).toEqual(['press']);
  });
});
