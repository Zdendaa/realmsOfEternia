import { expect, it } from 'vitest';
import { createFrameStepper, simClock } from './simClock';

it('runs no ticks and moves no clock while paused, and goes on where it stopped', () => {
  let ticks = 0;
  const step = createFrameStepper();
  const options = { paused: false, speed: 1, advance: () => ticks++ };
  step(0.15, options);
  const stopped = { ...simClock };
  expect(ticks).toBe(1);
  expect(stopped.alpha).toBeCloseTo(0.5);

  for (let i = 0; i < 100; i++) step(0.016, { ...options, paused: true });
  expect(ticks).toBe(1);
  expect(simClock).toEqual({ ...stopped, delta: 0 });

  step(0.06, options);
  expect(ticks).toBe(2);
  expect(simClock.alpha).toBeCloseTo(0.1);
});
