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
import { useGameStore } from '../../state/gameStore';
import { netGame, quitMatch, useNetStore } from '../../net/session';
import { LOCAL_PLAYER, MATCH, NETWORKED } from '../../state/matchConfig';
import { useMenuStore, type MenuPage } from '../../state/menuStore';
import { usePaused } from '../../state/pause';
import { Credits } from '../credits/Credits';
import { useLocalFaction } from '../../state/localFaction';
import { Controls } from './Controls';
import { LoadList, SaveForm } from './SaveList';
import { Settings } from './Settings';

const TITLES: Readonly<Record<MenuPage, string>> = {
  main: 'Menu',
  save: 'Save game',
  load: 'Load game',
  settings: 'Settings',
  controls: 'Controls',
  surrender: 'Surrender?',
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

/** A network match: pausing stops it for everyone; a public game limits how often. */
function PauseAll() {
  const paused = useNetStore((s) => s.hold?.kind === 'paused');
  const left = useNetStore((s) => s.pausesLeft);
  return (
    <button
      type="button"
      className="selection-action"
      disabled={!paused && left === 0}
      onClick={() => netGame.setPaused(!paused)}
    >
      {paused ? 'Resume the match' : `Pause for everyone${left === null ? '' : ` (${left} left)`}`}
    </button>
  );
}

/** Whether this player has already won or lost. */
const useDecided = () => useGameStore((s) => s.state.outcome[LOCAL_PLAYER] !== undefined);

function Surrender() {
  const paused = usePaused();
  const connected = useNetStore((s) => s.connected);
  return (
    <>
      <p>You lose the match. The others play on, and you can watch.</p>
      {paused && <p className="game-menu-note">Resume the match first.</p>}
      <button
        type="button"
        className="selection-action is-danger"
        disabled={paused || !connected}
        onClick={() => {
          useGameStore.getState().dispatch({ type: 'surrender' });
          useMenuStore.getState().close();
        }}
      >
        Surrender
      </button>
    </>
  );
}

function Leave() {
  const decided = useDecided();
  return (
    <>
      <p>
        {decided
          ? 'The match goes on without you. You can’t come back to it.'
          : 'Leaving counts as a defeat. The match goes on for the others, and you can’t come back to it.'}
      </p>
      <button
        type="button"
        className="selection-action is-danger"
        onClick={() => void quitMatch(() => window.location.assign(window.location.pathname))}
      >
        Leave
      </button>
    </>
  );
}

/**
 * The in-game menu (Esc). It lies over the game without covering it: the camera, the
 * selection and the panels go on working, also while the game is paused.
 */
export function GameMenu() {
  const faction = useLocalFaction();
  const page = useMenuStore((s) => s.page);
  const paused = usePaused();
  const unsaved = useSaveProblem((s) => s.failed);
  const decided = useDecided();
  const { back, close } = useMenuStore.getState();
  useEffect(listenForEscape, []);
  if (page === null) return null;
  return (
    <section className="hud-panel game-menu" role="dialog" aria-label={TITLES[page]}>
      <h2>
        {page === 'main' && paused
          ? 'Paused'
          : page === 'quit' && NETWORKED
            ? 'Leave the match?'
            : TITLES[page]}
      </h2>
      {page === 'main' && (
        <>
          <button type="button" className="selection-action" onClick={close}>
            Resume
          </button>
          {NETWORKED ? (
            <PauseAll />
          ) : (
            <>
              <Item page="save">Save game</Item>
              <Item page="load">Load game</Item>
            </>
          )}
          <Item page="settings">Settings</Item>
          <Item page="controls">Controls</Item>
          <Credits className="selection-action" />
          {NETWORKED && !decided && <Item page="surrender">Surrender</Item>}
          <Item page="quit">{NETWORKED ? 'Leave match' : 'Quit to main menu'}</Item>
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
      {page === 'controls' && <Controls faction={faction} />}
      {page === 'surrender' && <Surrender />}
      {page === 'quit' && (NETWORKED ? <Leave /> : <Quit />)}
      {page !== 'main' && (
        <button type="button" className="selection-action" onClick={back}>
          Back
        </button>
      )}
    </section>
  );
}
