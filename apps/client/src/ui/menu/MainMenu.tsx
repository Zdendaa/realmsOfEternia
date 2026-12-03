import { useEffect, useState } from 'react';
import { loadQuery, saveSlots } from '../../state/saveSlots';
import { Credits } from '../credits/Credits';
import { Controls } from './Controls';
import { LoadList } from './SaveList';
import { Settings } from './Settings';
import { SkirmishSetup } from './SkirmishSetup';

type Page = 'main' | 'new' | 'load' | 'settings' | 'controls';

const TITLES: Readonly<Record<Exclude<Page, 'main'>, string>> = {
  new: 'New game · Four Corners',
  load: 'Load game',
  settings: 'Settings',
  controls: 'Controls',
};

/** Starting a match loads the page again with it in the address (a link can be shared). */
const go = (query: string) => window.location.assign(window.location.pathname + query);

/** The first screen. */
export function MainMenu() {
  const [page, setPage] = useState<Page>('main');
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && !document.querySelector('dialog[open]')) setPage('main');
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
            {item('load', 'Load game')}
            {item('settings', 'Settings')}
            {item('controls', 'Controls')}
            <Credits className="selection-action" />
          </nav>
        ) : (
          <>
            <h2>{TITLES[page]}</h2>
            {page === 'new' && <SkirmishSetup onStart={go} />}
            {page === 'load' && <LoadList onLoad={(id) => go(loadQuery(id))} />}
            {page === 'settings' && <Settings />}
            {page === 'controls' && <Controls />}
            <button
              type="button"
              className="selection-action setup-back"
              onClick={() => setPage('main')}
            >
              Back
            </button>
          </>
        )}
      </section>
    </main>
  );
}
