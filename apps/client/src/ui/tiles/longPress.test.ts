import type { PointerEvent } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS } from '../../input/touch/gestures';
import { createLongPress } from './longPress';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const at = (x: number, pointerType = 'touch') =>
  ({ clientX: x, clientY: 0, pointerType, currentTarget: {} }) as unknown as PointerEvent;
const click = () => ({ preventDefault: vi.fn(), stopPropagation: vi.fn() });

it('opens after a held finger and swallows the click', () => {
  const open = vi.fn();
  const press = createLongPress(open);
  press.onPointerDown(at(0));
  vi.advanceTimersByTime(LONG_PRESS_MS);
  press.onPointerUp();
  const event = click();
  press.onClickCapture(event);
  expect(open).toHaveBeenCalledOnce();
  expect(event.stopPropagation).toHaveBeenCalled();
});

it('leaves a tap, a scroll and the mouse alone', () => {
  const open = vi.fn();
  const press = createLongPress(open);
  press.onPointerDown(at(0));
  press.onPointerUp();
  press.onPointerDown(at(0));
  press.onPointerMove(at(40));
  press.onPointerDown(at(0, 'mouse'));
  vi.advanceTimersByTime(LONG_PRESS_MS * 2);
  const event = click();
  press.onClickCapture(event);
  expect(open).not.toHaveBeenCalled();
  expect(event.stopPropagation).not.toHaveBeenCalled();
});
