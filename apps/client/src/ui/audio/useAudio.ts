import { useEffect } from 'react';
import { startSelectionAnswers } from '../../audio/answers';
import { initAudio } from '../../audio/engine';
import { attachUiSounds } from '../../audio/uiSounds';
import { startWorldSounds } from '../../audio/worldSounds';
import { useGameStore } from '../../state/gameStore';
import { LOCAL_PLAYER } from '../../state/matchConfig';
import { useAudioSettings } from '../../state/audioSettings';

/** Keys typed into a text field aren't shortcuts (sliders and checkboxes are fine). */
const isWriting = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && target.type !== 'range' && target.type !== 'checkbox');

/** Sound for the running game: engine, interface, world, units’ answers; M mutes. */
export function useAudio(): void {
  useEffect(() => {
    initAudio();
    const detach = attachUiSounds();
    const silenceWorld = startWorldSounds(LOCAL_PLAYER);
    const stopAnswers = startSelectionAnswers(
      () => useGameStore.getState().state.units,
      LOCAL_PLAYER,
    );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyM' || event.repeat || isWriting(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      useAudioSettings.getState().toggleMuted();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      detach();
      silenceWorld();
      stopAnswers();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
