import { useEffect, useState } from 'react';
import { SERVER_URL } from '../../net/config';
import { leaveGame, useNetStore } from '../../net/session';
import { loadQuery, saveSlots } from '../../state/saveSlots';
import { FriendGame } from '../net/FriendGame';
import { Credits } from '../credits/Credits';
import { Controls } from './Controls';
import { LoadList } from './SaveList';
import { Settings } from './Settings';
import { SkirmishSetup } from './SkirmishSetup';

type Page = 'main' | 'new' | 'friend' | 'load' | 'settings' | 'controls';

const TITLES: Readonly<Record<Exclude<Page, 'main'>, string>> = {
  new: 'New game',
  friend: 'Play with a friend',
  load: 'Load game',
  settings: 'Settings',
  controls: 'Controls',
};

/** Starting a match loads the page again with it in the address (a link can be shared). */
const go = (query: string) => window.location.assign(window.location.pathname + query);

/** The code an invite link carries (`?join=ABCDE`). */
const invited = () => new URLSearchParams(window.location.search).get('join') ?? '';

/** The first screen. */
export function MainMenu() {
  const [page, setPage] = useState<Page>(() =>
    // An invite link, or a page on its way back into a rematch lobby.
    SERVER_URL && (invited() || useNetStore.getState().phase !== 'idle') ? 'friend' : 'main',
  );
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && !document.querySelector('dialog[open]')) {
        leaveGame();
        setPage('main');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  // The newest one that can be loaded; read again whenever the menu comes back.
  const newest = page === 'main' ? saveSlots.list().find((slot) => slot.fits) : undefined;
  const item = (target: Page, name: string) => (
    <button type="button" className="selection-action" onClick={() => setPage(target)}>
      {name}
    </button>
  );
  return (
    <main className="setup">
      <section className="hud-panel setup-panel">
        <h1>Realms of Eternia</h1>
        {page === 'main' ? (
          <nav className="main-menu" aria-label="Main menu">
            {newest && (
              <button
                type="button"
                className="selection-action setup-start"
                onClick={() => go(loadQuery(newest.id))}
              >
                Continue
                <small>
                  {newest.info.name} · {new Date(newest.info.savedAt).toLocaleString()}
                </small>
              </button>
            )}
            {item('new', 'New game')}
            {SERVER_URL && item('friend', 'Play with a friend')}
            {item('load', 'Load game')}
            {item('settings', 'Settings')}
            {item('controls', 'Controls')}
            <Credits className="selection-action" />
          </nav>
        ) : (
          <>
            <h2>{TITLES[page]}</h2>
            {page === 'new' && <SkirmishSetup onStart={go} />}
            {page === 'friend' && <FriendGame invited={invited().toUpperCase()} />}
            {page === 'load' && <LoadList onLoad={(id) => go(loadQuery(id))} />}
            {page === 'settings' && <Settings />}
            {page === 'controls' && <Controls />}
            <button
              type="button"
              className="selection-action setup-back"
              onClick={() => {
                leaveGame();
                setPage('main');
              }}
            >
              Back
            </button>
          </>
        )}
      </section>
    </main>
  );
}
