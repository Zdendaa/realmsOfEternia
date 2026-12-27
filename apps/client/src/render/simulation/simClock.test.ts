import { describe, expect, it } from 'vitest';
import { createFrameStepper, createNetworkStepper, simClock } from './simClock';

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

describe('the clock of a network match', () => {
  const run = (frames: readonly number[], arrive: (frame: number) => number) => {
    const step = createNetworkStepper();
    let waiting = 0;
    const ran: number[] = [];
    frames.forEach((delta, i) => {
      waiting += arrive(i);
      let now = 0;
      step(delta, {
        waiting: () => waiting,
        advance: () => {
          waiting -= 1;
          now += 1;
        },
      });
      ran.push(now);
    });
    return { ran, waiting };
  };

  it('runs each tick when its time has come, not before', () => {
    const { ran } = run([0.05, 0.05, 0.05, 0.05], (i) => (i % 2 === 0 ? 1 : 0));
    expect(ran).toEqual([0, 1, 0, 1]);
  });

  /** Ticks every 100 ms at 60 fps, one of them `late` ms late; how long the last waited. */
  const waitAfterHiccup = (late: number) => {
    const step = createNetworkStepper();
    let arrived = 0;
    let ran = 0;
    let waited = 0;
    for (let now = 0; now < 8000; now += 1000 / 60) {
      // Tick 30 is late; the ones behind it in the stream come with it.
      while (arrived < 75 && now >= Math.max(arrived * 100, arrived >= 30 ? 3000 + late : 0)) {
        arrived += 1;
      }
      step(1 / 60, {
        waiting: () => arrived - ran,
        advance: () => {
          waited = now - ran * 100;
          ran += 1;
        },
      });
    }
    expect(ran).toBe(75);
    return waited;
  };

  it('wins back the delay a late tick left behind', () => {
    expect(waitAfterHiccup(90)).toBeLessThan(40);
    expect(waitAfterHiccup(390)).toBeLessThan(40);
  });

  it('holds still with nothing to run', () => {
    expect(run([0.2, 0.2], () => 0).ran).toEqual([0, 0]);
    expect(simClock.alpha).toBe(1);
  });

  it('catches up when ticks have piled up, keeping a little back', () => {
    const { ran, waiting } = run([0.016], () => 10);
    expect(ran).toEqual([8]);
    expect(waiting).toBe(2);
  });
});
