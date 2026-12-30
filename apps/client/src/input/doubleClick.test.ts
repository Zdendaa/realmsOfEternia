import { describe, expect, it } from 'vitest';
import { createDoubleClick, type Click } from './doubleClick';

const click = (more: Partial<Click> = {}): Click => ({
  x: 100,
  y: 100,
  time: 0,
  unitId: 4,
  modified: false,
  ...more,
});

describe('double click', () => {
  const second = (first: Partial<Click>, next: Partial<Click>) => {
    const clicks = createDoubleClick();
    expect(clicks.click(click(first))).toBe(false);
    return clicks.click(click({ time: 200, ...next }));
  };

  it('is two quick clicks close together on own units', () => {
    expect(second({}, {})).toBe(true);
    expect(second({}, { x: 105 })).toBe(true);
    // The pointer may find a neighbour in a crowd.
    expect(second({}, { unitId: 5 })).toBe(true);
  });

  it('is not two slow, distant or modified clicks, or clicks on nothing', () => {
    expect(second({}, { time: 500 })).toBe(false);
    expect(second({}, { x: 120 })).toBe(false);
    expect(second({}, { modified: true })).toBe(false);
    expect(second({ modified: true }, {})).toBe(false);
    expect(second({ unitId: null }, {})).toBe(false);
    expect(second({}, { unitId: null })).toBe(false);
  });

  it('starts over after a double click or a reset', () => {
    const clicks = createDoubleClick();
    clicks.click(click());
    expect(clicks.click(click({ time: 100 }))).toBe(true);
    expect(clicks.click(click({ time: 200 }))).toBe(false);
    clicks.reset();
    expect(clicks.click(click({ time: 300 }))).toBe(false);
  });
});
