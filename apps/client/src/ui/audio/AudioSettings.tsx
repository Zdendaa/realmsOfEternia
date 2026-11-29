import { useState, useSyncExternalStore } from 'react';
import { audioStatus, playSound, subscribeAudioStatus } from '../../audio/engine';
import { useAudioSettings, VOLUME_CHANNELS, type VolumeChannel } from '../../state/audioSettings';
import { Credits } from '../credits/Credits';

const LABELS: Readonly<Record<VolumeChannel, string>> = {
  master: 'Master',
  music: 'Music',
  effects: 'Effects',
  ambient: 'Ambient',
  voice: 'Voices',
  alerts: 'Alerts',
  ui: 'Interface',
};

/** The sound button in the settings panel, and the volume sliders it opens. */
export function AudioSettings() {
  const [open, setOpen] = useState(false);
  const volumes = useAudioSettings((s) => s.volumes);
  const muted = useAudioSettings((s) => s.muted);
  const muteWhenHidden = useAudioSettings((s) => s.muteWhenHidden);
  const { setVolume, toggleMuted, toggleMuteWhenHidden } = useAudioSettings.getState();
  const status = useSyncExternalStore(subscribeAudioStatus, audioStatus);

  let label = muted ? '🔇 Sound off' : '🔊 Sound';
  if (status === 'unavailable') label = '🔇 No sound';
  else if (status === 'locked' && !muted) label = '🔇 Click for sound';

  return (
    <div className="audio-settings">
      <button
        type="button"
        className="audio-button"
        aria-expanded={open}
        onClick={() => {
          playSound(open ? 'uiClose' : 'uiOpen');
          setOpen(!open);
        }}
      >
        {label}
      </button>
      {open && (
        <div className="hud-panel audio-panel" role="group" aria-label="Sound settings">
          {VOLUME_CHANNELS.map((channel) => (
            <label key={channel} className="audio-slider">
              <span>{LABELS[channel]}</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(volumes[channel] * 100)}
                onChange={(event) => setVolume(channel, Number(event.target.value) / 100)}
                // A sample at the new volume when the slider is let go.
                onPointerUp={() => playSound('uiClick')}
              />
              <output>{Math.round(volumes[channel] * 100)}</output>
            </label>
          ))}
          <label>
            <input type="checkbox" checked={muted} onChange={toggleMuted} />
            Mute all (M)
          </label>
          <label>
            <input type="checkbox" checked={muteWhenHidden} onChange={toggleMuteWhenHidden} />
            Silent in a hidden tab
          </label>
          <Credits className="audio-button" />
        </div>
      )}
    </div>
  );
}
