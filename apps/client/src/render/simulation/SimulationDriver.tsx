import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { useGameStore } from '../../state/gameStore';
import { isPaused } from '../../state/pause';
import { useSettingsStore } from '../../state/settingsStore';
import { timedTick } from '../../dev/perfStats';
import { createFrameStepper } from './simClock';

/** One tick; development builds time it for the F9 overlay. */
const advance = import.meta.env.DEV
  ? () => timedTick(useGameStore.getState().advance)
  : () => useGameStore.getState().advance();

/**
 * Runs the simulation at its fixed tick rate from the render loop and publishes
 * `simClock`. Mount it before anything that reads it, so its frame callback runs first.
 */
export function SimulationDriver() {
  const [step] = useState(createFrameStepper);

  useFrame((_, delta) =>
    step(delta, {
      paused: isPaused(),
      // The dev panel can run the ticks faster; the rules are the same at any speed.
      speed: import.meta.env.DEV ? useSettingsStore.getState().gameSpeed : 1,
      advance,
    }),
  );

  return null;
}
