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

/** When the last frame ran the clock. */
let lastFrame = 0;
/** No frame for this long: the page isn't drawing (a hidden tab, a covered window). */
const STALE_MS = 500;

export const frameIsStale = (now = performance.now()) =>
  now - lastFrame > STALE_MS || (typeof document !== 'undefined' && document.hidden);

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

export interface NetworkFrame {
  /** Ticks received from the server and not yet run. */
  waiting: () => number;
  advance: () => void;
}

/** More ticks waiting than this (a hiccup, a slow frame) are run at once. */
const BUFFERED = 2;
/** How many ticks back the delay the clock adds of its own is measured (2 s). */
const WINDOW = 20;
/** Delay worth keeping against uneven delivery, in seconds: under a frame. */
const SLACK = 0.012;
/** How much faster than real time the clock may run to shed the rest. */
const MAX_HASTE = 0.25;

/**
 * The clock of a network match: the server decides when a tick happens, this runs each
 * when its time has come here. With nothing to run it holds still on the newest state;
 * fallen behind, it runs several a frame.
 *
 * A tick that arrived late leaves this clock late too, and every order after it would
 * wait that much longer. So it watches how long ticks lie here before they run: when even
 * the shortest of the last `WINDOW` waits was needless, it runs a little fast until it
 * isn't. The wait thereby settles at what the connection's jitter asks for. Only the time
 * a tick is run changes, never which tick an order is in, so this can't desync.
 */
export function createNetworkStepper() {
  let accumulator = 0;
  /** Seconds since the last tick ran. */
  let quiet = 0;
  /** Seconds of frames seen, and when each tick not yet run was first seen. */
  let now = 0;
  let arrived: number[] = [];
  /** How long each of the last ticks waited. */
  const waits: number[] = [];
  return (delta: number, { waiting, advance }: NetworkFrame) => {
    lastFrame = performance.now();
    const frame = Math.min(delta, MAX_CATCH_UP);
    now += delta;
    while (arrived.length < waiting()) arrived.push(now);
    // Ticks run elsewhere meanwhile (a hidden tab) are no longer waiting.
    arrived = arrived.slice(arrived.length - waiting());
    const excess = waits.length < WINDOW ? 0 : Math.min(...waits) - SLACK;
    const haste = Math.min(MAX_HASTE, Math.max(0, excess) * 2);
    accumulator += frame * (1 + haste);
    quiet += delta;
    const started = lastFrame;
    while (
      waiting() > 0 &&
      (accumulator >= TICK_SECONDS || waiting() > BUFFERED) &&
      performance.now() - started <= FAST_BUDGET_MS
    ) {
      accumulator = Math.max(0, accumulator - TICK_SECONDS);
      quiet = 0;
      waits.push(now - (arrived.shift() ?? now));
      if (waits.length > WINDOW) waits.shift();
      advance();
    }
    accumulator = Math.min(accumulator, TICK_SECONDS);
    // Waiting for the server: animation stands still, as in a pause.
    const moving = quiet < STALE_MS / 1000 ? frame * (1 + haste) : 0;
    simClock.delta = moving;
    simClock.time += moving;
    simClock.alpha = accumulator / TICK_SECONDS;
  };
}
