import { useEffect } from 'react';
import { listenForEscape } from '../../input/escape';
import { useMenuStore, type MenuPage } from '../../state/menuStore';
import { usePaused } from '../../state/pause';
import { Credits } from '../credits/Credits';
import { Controls } from './Controls';
import { Settings } from './Settings';

const TITLES: Readonly<Record<MenuPage, string>> = {
  main: 'Menu',
  settings: 'Settings',
  controls: 'Controls',
  quit: 'Quit to main menu?',
};

const Item = ({ page, children }: { page: MenuPage; children: string }) => (
  <button
    type="button"
    className="selection-action"
    onClick={() => useMenuStore.getState().show(page)}
  >
    {children}
  </button>
);

/**
 * The in-game menu (Esc). It lies over the game without covering it: the camera, the
 * selection and the panels go on working, also while the game is paused.
 */
export function GameMenu() {
  const page = useMenuStore((s) => s.page);
  const paused = usePaused();
  const { back, close } = useMenuStore.getState();
  useEffect(listenForEscape, []);
  if (page === null) return null;
  return (
    <section className="hud-panel game-menu" role="dialog" aria-label={TITLES[page]}>
      <h2>{page === 'main' && paused ? 'Paused' : TITLES[page]}</h2>
      {page === 'main' && (
        <>
          <button type="button" className="selection-action" onClick={close}>
            Resume
          </button>
          <Item page="settings">Settings</Item>
          <Item page="controls">Controls</Item>
          <Credits className="selection-action" />
          <Item page="quit">Quit to main menu</Item>
          {paused && <p className="game-menu-note">You can look around, but not give orders.</p>}
        </>
      )}
      {page === 'settings' && <Settings />}
      {page === 'controls' && <Controls />}
      {page === 'quit' && (
        <>
          <p>This match will be lost.</p>
          <button
            type="button"
            className="selection-action is-danger"
            onClick={() => window.location.assign(window.location.pathname)}
          >
            Quit
          </button>
        </>
      )}
      {page !== 'main' && (
        <button type="button" className="selection-action" onClick={back}>
          Back
        </button>
      )}
    </section>
  );
}
