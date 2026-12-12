/**
 * The cave's noise and the dragon (Phase 9c, C.5). All integers: noise is counted per
 * tick (10 per second), timers in ticks, so the simulation stays deterministic. The
 * numbers are tuned by `sim/src/cave/noise.test.ts` (how many mines wake the dragon, and
 * how fast) and by the dragon's balance tests.
 */
export const CAVE_RULES = {
  /** Noise a working miner at a cave mine adds, to the cave and to its owner, each tick. */
  perMiner: 4,
  /** Every tick noise falls by its value over this, rounded up (so it always dies away). */
  decayDivisor: 128,
  /** The cave's noise at which the ground trembles (an event; re-armed below `trembleReset`). */
  tremble: 600,
  trembleReset: 300,
  /** The noise at which the dragon starts to stir. */
  wake: 1500,
  /** Ticks the noise must stay at `wake` or more before it wakes (the countdown). */
  stirTicks: 150,
  /** A rampage ends this many ticks after the dragon woke, wherever it is (3 minutes). */
  rampageTicks: 1800,
  /** An awake dragon with nothing to fight for this long goes home (30 seconds). */
  quietTicks: 300,
  /** A returning dragon is home within this distance of its lair. */
  homeRadius: 2,
  /** Ticks a sleeping dragon needs to heal fully (2 minutes). */
  healTicks: 1200,
} as const;
