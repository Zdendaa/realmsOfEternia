import { useFrame } from '@react-three/fiber';
import { SIMULATION_TICK_MS } from '@roe/shared';
import { useRef } from 'react';
import { useGameStore } from '../../state/gameStore';
import { useSettingsStore } from '../../state/settingsStore';
import { simClock } from './simClock';

const TICK_SECONDS = SIMULATION_TICK_MS / 1000;
/** Longest frame gap that is caught up on; longer pauses (a hidden tab) are dropped. */
const MAX_CATCH_UP = 0.25;

/**
 * Most time one frame spends on ticks when running faster than real time; what doesn't
 * fit is dropped, so a slow machine runs less fast instead of freezing.
 */
const FAST_BUDGET_MS = 24;

/**
 * Runs the simulation at its fixed tick rate from the render loop (fixed-timestep
 * accumulator) and publishes the interpolation factor. Mount it before anything that
 * reads `simClock`, so its frame callback runs first.
 */
export function SimulationDriver() {
  const accumulator = useRef(0);

  useFrame((_, delta) => {
    const frame = Math.min(delta, MAX_CATCH_UP);
    simClock.time += frame;
    // The dev panel can run the ticks faster; the rules are the same at any speed.
    const speed = import.meta.env.DEV ? useSettingsStore.getState().gameSpeed : 1;
    accumulator.current += frame * speed;
    const started = performance.now();
    while (accumulator.current >= TICK_SECONDS) {
      accumulator.current -= TICK_SECONDS;
      useGameStore.getState().advance();
      if (speed > 1 && performance.now() - started > FAST_BUDGET_MS) {
        accumulator.current %= TICK_SECONDS;
      }
    }
    simClock.alpha = accumulator.current / TICK_SECONDS;
  });

  return null;
}
