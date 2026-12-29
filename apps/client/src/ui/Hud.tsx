import { useCompact } from '../state/layout';
import { useMenuStore } from '../state/menuStore';
import { SoundButton } from './audio/SoundButton';

/** The game's name, and the way to the menu. */
export function Hud() {
  const compact = useCompact();
  const toggleMenu = () => {
    const { page, show, close } = useMenuStore.getState();
    if (page === null) show('main');
    else close();
  };
  return (
    <div className="hud">
      <header className="hud-panel hud-title">
        <h1>Realms of Eternia</h1>
      </header>
      <div className="hud-panel hud-menu">
        {/* On a phone the sound is switched in the menu's settings. */}
        {!compact && <SoundButton />}
        <button
          type="button"
          className="selection-action"
          aria-label={compact ? 'Menu' : undefined}
          onClick={toggleMenu}
        >
          {compact ? '☰' : 'Menu (Esc)'}
        </button>
      </div>
    </div>
  );
}
