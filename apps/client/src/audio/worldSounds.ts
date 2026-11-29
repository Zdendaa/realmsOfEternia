import { SIMULATION_TICK_MS, type PlayerId } from '@roe/shared';
import type { SimEvent } from '@roe/sim';
import { cameraEar } from '../render/camera/cameraFocus';
import { useSettingsStore } from '../state/settingsStore';
import { subscribeSimEvents } from '../state/simEvents';
import { playSound } from './engine';
import { cueForEvent } from './eventCues';
import { ticksToPlay } from './mix/pace';
import { planTick, type Wanted } from './mix/plan';

/**
 * The picture is drawn between the previous tick and the current one, so it shows a
 * blow up to one tick after the simulation struck it: world sounds wait as long.
 */
const SOUND_DELAY = SIMULATION_TICK_MS / 1000;

/** Plays what `player` is told of. Returns how to stop. */
export function startWorldSounds(player: PlayerId): () => void {
  let waiting: (readonly SimEvent[])[] = [];
  let stopped = false;

  const flush = () => {
    const batches = waiting;
    waiting = [];
    if (stopped) return;
    const speed = import.meta.env.DEV ? useSettingsStore.getState().gameSpeed : 1;
    for (const events of ticksToPlay(batches, speed)) {
      const wanted: Wanted[] = [];
      for (const event of events) {
        const cue = cueForEvent(event, player);
        if (cue) wanted.push(cue);
      }
      for (const { sound, gain, pan, place } of planTick(wanted, cameraEar)) {
        playSound(sound, {
          gain,
          pan,
          delay: SOUND_DELAY,
          ...(place === undefined ? {} : { place }),
        });
      }
    }
  };

  const unsubscribe = subscribeSimEvents((events) => {
    // All ticks of one frame run before the microtask, so they are judged together.
    if (waiting.push(events) === 1) queueMicrotask(flush);
  });
  return () => {
    stopped = true;
    unsubscribe();
  };
}
