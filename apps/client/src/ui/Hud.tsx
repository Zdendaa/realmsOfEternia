import { useMenuStore } from '../state/menuStore';
import { SoundButton } from './audio/SoundButton';

/** The game's name, and the way to the menu. */
export function Hud() {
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
        <SoundButton />
        <button type="button" className="selection-action" onClick={toggleMenu}>
          Menu (Esc)
        </button>
      </div>
    </div>
  );
}
