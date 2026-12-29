import { MUSIC, SOUND_FILES, SOUND_ROOT, type SoundFileId } from '@roe/game-data';
import { fileUrl } from '../../assets/fileUrl';
import { audioOutput } from '../engine';
import { dbToGain } from '../mix/variation';
import type { Deck } from './player';

const FADED = 0.0001;

/**
 * A deck on an `<audio>` element, so a track is streamed and never decoded whole, fed
 * into the music bus. The element is kept for the page's life: it can be connected to
 * Web Audio only once, and Safari remembers that the player let this one play.
 */
export function createWebDeck(): (Deck & { debug: () => object }) | null {
  const output = audioOutput('music');
  if (!output) return null;
  const { context, bus } = output;
  const element = new Audio();
  element.preload = 'none';
  const fader = new GainNode(context, { gain: 0 });
  context.createMediaElementSource(element).connect(fader).connect(bus);
  /** The fader's full level for the loaded file. */
  let full = 0;
  let failed = false;
  let wanted = false;
  element.addEventListener('error', () => (failed = true));

  const start = () => {
    element.play().catch((error: unknown) => {
      // The browser wants a click or a key first: try again inside the next one.
      if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') return;
      // iOS only takes the end of a tap (`pointerup`, `touchend`).
      const events = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const;
      const retry = () => {
        for (const event of events) window.removeEventListener(event, retry, true);
        if (wanted) start();
      };
      for (const event of events) window.addEventListener(event, retry, true);
    });
  };

  return {
    load(file: SoundFileId, loop) {
      failed = false;
      full = MUSIC.volume * dbToGain(SOUND_FILES[file].gainDb);
      fader.gain.cancelScheduledValues(context.currentTime);
      fader.gain.setValueAtTime(0, context.currentTime);
      element.loop = loop;
      element.src = fileUrl(`${SOUND_ROOT}/${file}`);
    },
    play() {
      wanted = true;
      start();
    },
    pause() {
      wanted = false;
      element.pause();
    },
    fade(level, seconds) {
      const now = context.currentTime;
      const from = Math.max(fader.gain.value, FADED);
      fader.gain.cancelScheduledValues(now);
      fader.gain.setValueAtTime(from, now);
      fader.gain.linearRampToValueAtTime(level * full, now + Math.max(seconds, 0.05));
    },
    remaining: () =>
      Number.isFinite(element.duration) ? element.duration - element.currentTime : null,
    finished: () => failed || element.ended,
    debug: () => ({
      src: element.src.split('/').pop() ?? '',
      time: +element.currentTime.toFixed(2),
      duration: +element.duration.toFixed(1),
      paused: element.paused,
      level: full ? +(fader.gain.value / full).toFixed(2) : 0,
    }),
  };
}
