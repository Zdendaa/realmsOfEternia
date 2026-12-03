import { useEffect } from 'react';
import { startSelectionAnswers } from '../../audio/answers';
import { startAmbience } from '../../audio/ambience/ambience';
import { initAudio, setHushed } from '../../audio/engine';
import { startMusic } from '../../audio/music/music';
import { attachUiSounds } from '../../audio/uiSounds';
import { startWorldSounds } from '../../audio/worldSounds';
import { useGameStore } from '../../state/gameStore';
import { LOCAL_PLAYER } from '../../state/matchConfig';
import { isPaused, subscribePaused } from '../../state/pause';
import { useAudioSettings } from '../../state/audioSettings';

/** Keys typed into a text field aren't shortcuts (sliders and checkboxes are fine). */
const isWriting = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && target.type !== 'range' && target.type !== 'checkbox');

/** Sound for the running game: engine, interface, world, ambience, music, units’ answers; M mutes. */
export function useAudio(): void {
  useEffect(() => {
    initAudio();
    const detach = attachUiSounds();
    const silenceWorld = startWorldSounds(LOCAL_PLAYER);
    const stopAmbience = startAmbience(LOCAL_PLAYER);
    const stopMusic = startMusic(LOCAL_PLAYER);
    const stopAnswers = startSelectionAnswers(() => useGameStore.getState().state, LOCAL_PLAYER);
    setHushed(isPaused());
    const stopHushing = subscribePaused(setHushed);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyM' || event.repeat || isWriting(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      useAudioSettings.getState().toggleMuted();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      detach();
      silenceWorld();
      stopAmbience();
      stopMusic();
      stopAnswers();
      stopHushing();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
