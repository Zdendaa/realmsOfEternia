import { SIMULATION_TICK_MS } from '@roe/shared';

/**
 * Where rendering is between two simulation ticks: 0 = the previous state, 1 = the
 * current one. Written by `SimulationDriver` every frame, read by interpolating renderers.
 * A plain module value, not React state: it changes every frame.
 */
export const simClock = {
  alpha: 0,
  /** Seconds of the game rendered so far (it stands still in a pause); drives animation. */
  time: 0,
  /** Seconds this frame added to `time`: 0 while paused. What moves in the world uses it. */
  delta: 0,
};

const TICK_SECONDS = SIMULATION_TICK_MS / 1000;
/** Longest frame gap that is caught up on; longer pauses (a hidden tab) are dropped. */
const MAX_CATCH_UP = 0.25;
/**
 * Most time one frame spends on ticks when running faster than real time; what doesn't
 * fit is dropped, so a slow machine runs less fast instead of freezing.
 */
const FAST_BUDGET_MS = 24;

export interface FrameOptions {
  paused: boolean;
  /** Times real time (the dev panel). */
  speed: number;
  /** Runs one tick. */
  advance: () => void;
}

/** A fixed-timestep accumulator: call it once per frame with the seconds since the last. */
export function createFrameStepper() {
  let accumulator = 0;
  return (delta: number, { paused, speed, advance }: FrameOptions) => {
    const frame = paused ? 0 : Math.min(delta, MAX_CATCH_UP);
    simClock.delta = frame;
    simClock.time += frame;
    accumulator += frame * speed;
    const started = performance.now();
    while (accumulator >= TICK_SECONDS) {
      accumulator -= TICK_SECONDS;
      advance();
      if (speed > 1 && performance.now() - started > FAST_BUDGET_MS) accumulator %= TICK_SECONDS;
    }
    simClock.alpha = accumulator / TICK_SECONDS;
  };
}
