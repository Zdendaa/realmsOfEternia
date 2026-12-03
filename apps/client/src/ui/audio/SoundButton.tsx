import { useRef, useSyncExternalStore } from 'react';
import { audioStatus, subscribeAudioStatus } from '../../audio/engine';
import { useAudioSettings } from '../../state/audioSettings';

/** Says whether there is sound, and turns it off and on (the volumes are in the menu). */
export function SoundButton() {
  const muted = useAudioSettings((s) => s.muted);
  const status = useSyncExternalStore(subscribeAudioStatus, audioStatus);
  /** The press that lets the sound start must not mute it at once. */
  const starting = useRef(false);
  let label = muted ? '🔇 Sound off' : '🔊 Sound';
  if (status === 'unavailable') label = '🔇 No sound';
  else if (status === 'locked' && !muted) label = '🔇 Click for sound';
  return (
    <button
      type="button"
      className="audio-button"
      onPointerDown={() => (starting.current = audioStatus() !== 'running')}
      onClick={() => {
        if (!starting.current) useAudioSettings.getState().toggleMuted();
        starting.current = false;
      }}
    >
      {label}
    </button>
  );
}
