import { useEffect, useState } from 'react';
import { listenForEscape } from '../../input/escape';
import {
  isOver,
  loadFromMatch,
  matchAsText,
  quitToMenu,
  saveMatch,
  useSaveProblem,
} from '../../state/autosave';
import { MATCH } from '../../state/matchConfig';
import { useMenuStore, type MenuPage } from '../../state/menuStore';
import { usePaused } from '../../state/pause';
import { Credits } from '../credits/Credits';
import { Controls } from './Controls';
import { LoadList, SaveForm } from './SaveList';
import { Settings } from './Settings';

const TITLES: Readonly<Record<MenuPage, string>> = {
  main: 'Menu',
  save: 'Save game',
  load: 'Load game',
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

function Quit() {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <p>
        {isOver()
          ? 'The match is over.'
          : failed
            ? 'The match could not be saved: the browser’s storage is full or blocked. It will be lost.'
            : 'The match is saved: Continue in the main menu goes on with it.'}
      </p>
      <button
        type="button"
        className="selection-action is-danger"
        onClick={() => setFailed(!quitToMenu(failed))}
      >
        {failed ? 'Quit anyway' : 'Quit'}
      </button>
    </>
  );
}

/**
 * The in-game menu (Esc). It lies over the game without covering it: the camera, the
 * selection and the panels go on working, also while the game is paused.
 */
export function GameMenu() {
  const page = useMenuStore((s) => s.page);
  const paused = usePaused();
  const unsaved = useSaveProblem((s) => s.failed);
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
          <Item page="save">Save game</Item>
          <Item page="load">Load game</Item>
          <Item page="settings">Settings</Item>
          <Item page="controls">Controls</Item>
          <Credits className="selection-action" />
          <Item page="quit">Quit to main menu</Item>
          {unsaved && (
            <p className="selection-issue" role="alert">
              The browser can’t keep saves. Use Save game to download one.
            </p>
          )}
          {paused && <p className="game-menu-note">You can look around, but not give orders.</p>}
        </>
      )}
      {page === 'save' && (
        <SaveForm suggested={MATCH.map.name} save={saveMatch} asText={matchAsText} />
      )}
      {page === 'load' && <LoadList onLoad={loadFromMatch} />}
      {page === 'settings' && <Settings />}
      {page === 'controls' && <Controls />}
      {page === 'quit' && <Quit />}
      {page !== 'main' && (
        <button type="button" className="selection-action" onClick={back}>
          Back
        </button>
      )}
    </section>
  );
}
