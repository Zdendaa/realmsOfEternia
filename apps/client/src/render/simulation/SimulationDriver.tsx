import { useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { netGame } from '../../net/session';
import { useGameStore } from '../../state/gameStore';
import { NETWORKED } from '../../state/matchConfig';
import { isPaused } from '../../state/pause';
import { useSettingsStore } from '../../state/settingsStore';
import { timedTick } from '../../dev/perfStats';
import { createFrameStepper, createNetworkStepper } from './simClock';

/** One tick; development builds time it for the F9 overlay. */
const advance = import.meta.env.DEV
  ? () => timedTick(useGameStore.getState().advance)
  : () => useGameStore.getState().advance();

const waiting = () => netGame.waiting;

/**
 * Runs the simulation at its fixed tick rate from the render loop and publishes
 * `simClock`; in a network match the server's ticks set the pace. Mount it before
 * anything that reads it, so its frame callback runs first.
 */
export function SimulationDriver() {
  const [step] = useState(createFrameStepper);
  const [follow] = useState(createNetworkStepper);

  useFrame((_, delta) => {
    if (NETWORKED) return follow(delta, { waiting, advance });
    step(delta, {
      paused: isPaused(),
      // The dev panel can run the ticks faster; the rules are the same at any speed.
      speed: import.meta.env.DEV ? useSettingsStore.getState().gameSpeed : 1,
      advance,
    });
  });

  return null;
}
