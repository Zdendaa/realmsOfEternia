import { GAME_SPEEDS, useSettingsStore } from '../../state/settingsStore';

/** Development only: runs the game faster, to get to the later stages of a match. */
export function DevSpeed() {
  const speed = useSettingsStore((s) => s.gameSpeed);
  const setSpeed = useSettingsStore((s) => s.setGameSpeed);
  return (
    <div className="dev-speed" role="group" aria-label="Game speed">
      <span>Speed</span>
      {GAME_SPEEDS.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={speed === value}
          onClick={() => setSpeed(value)}
        >
          {value === 1 ? '1×' : `▶▶ ${value}×`}
        </button>
      ))}
    </div>
  );
}
