import { SETTINGS, useSettingsStore, type Setting } from '../../state/settingsStore';
import { SoundSettings } from '../audio/SoundSettings';

const LABELS: Readonly<Record<Setting, [name: string, hint?: string]>> = {
  lowQuality: ['Low quality', 'For phones: fewer pixels, no shadows, grass or effects'],
  shadows: ['Shadows'],
  fireAndSmoke: ['Fire and smoke', 'On damaged buildings, and dust when one falls'],
  edgeScroll: ['Edge scrolling'],
  allHealthBars: ['All health bars', 'Hold Alt to show them for a moment'],
  showStats: ['FPS stats'],
  firstMatchGuide: ['First-minutes guide', 'A short checklist while a match begins'],
};

/** Everything the player can set: the picture, the camera and the sound. */
export function Settings() {
  const settings = useSettingsStore();
  return (
    <div className="settings">
      <section aria-label="Game settings">
        {SETTINGS.map((setting) => {
          const [name, hint] = LABELS[setting];
          // Off under Low quality, whatever they say.
          const overridden =
            settings.lowQuality && (setting === 'shadows' || setting === 'fireAndSmoke');
          return (
            <label key={setting} title={hint}>
              <input
                type="checkbox"
                checked={settings[setting] && !overridden}
                disabled={overridden}
                onChange={() => settings.toggle(setting)}
              />
              {name}
            </label>
          );
        })}
      </section>
      <SoundSettings />
    </div>
  );
}
