import { useEffect } from 'react';
import { initAudio } from '../../audio/engine';
import { attachUiSounds } from '../../audio/uiSounds';
import { useAudioSettings } from '../../state/audioSettings';

/** Keys typed into a text field aren't shortcuts (sliders and checkboxes are fine). */
const isWriting = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement && target.type !== 'range' && target.type !== 'checkbox');

/** Sound for the running game: starts the engine and the interface sounds; M mutes. */
export function useAudio(): void {
  useEffect(() => {
    initAudio();
    const detach = attachUiSounds();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyM' || event.repeat || isWriting(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      useAudioSettings.getState().toggleMuted();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      detach();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
