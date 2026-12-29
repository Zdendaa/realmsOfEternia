import { useEffect, useState, type ComponentType } from 'react';
import files from 'virtual:game-files';
import { fileStore } from '../assets/fileUrl';
import { useCompact } from '../state/layout';
import { SaveError } from '../state/saveError';
import { useWakeLock } from '../state/wakeLock';

const FILES = files.map(([path, bytes]) => ({ path, bytes }));

type Loaded =
  | { kind: 'ready'; Game: ComponentType }
  /** Files didn't arrive, or the game's code didn't start. */
  | { kind: 'files' | 'code' }
  | { kind: 'save'; error: SaveError };

async function loadGame(onProgress: (share: number) => void): Promise<Loaded> {
  try {
    await fileStore.load(FILES, onProgress);
  } catch {
    return { kind: 'files' };
  }
  try {
    return { kind: 'ready', Game: (await import('../Game')).default };
  } catch (error) {
    console.error(error);
    return error instanceof SaveError ? { kind: 'save', error } : { kind: 'code' };
  }
}

/**
 * Downloads the whole game, then starts the match: nothing is fetched while it runs, so
 * it doesn't notice a lost connection. The game's code is imported last, because importing
 * it creates the match.
 */
export function LoadGame() {
  const [share, setShare] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(1);
  // A locked phone would stop the download; the running match holds its own lock.
  useWakeLock(useCompact() && loaded === null);
  useEffect(() => {
    let current = true;
    void loadGame(setShare).then((result) => current && setLoaded(result));
    return () => void (current = false);
  }, [attempt]);

  // For the boundary around this.
  if (loaded?.kind === 'save') throw loaded.error;
  if (loaded?.kind === 'ready') return <loaded.Game />;
  const retry = () => {
    // Browsers may remember code that failed: only a fresh page asks for it again.
    if (loaded?.kind === 'code') return window.location.reload();
    setLoaded(null);
    setAttempt(attempt + 1);
  };
  return (
    <main className="setup">
      <section className="hud-panel setup-panel load-game">
        <h1>Realms of Eternia</h1>
        {loaded === null ? (
          <>
            <p role="status">{share < 1 ? 'Loading…' : 'Building the world…'}</p>
            <progress value={share} aria-label="Loading" />
          </>
        ) : (
          <>
            <p role="alert">
              {loaded.kind === 'files'
                ? 'Some of the game’s files couldn’t be downloaded. Check the connection and try again.'
                : 'The game couldn’t start.'}
            </p>
            <button type="button" className="selection-action" onClick={retry}>
              Try again
            </button>
          </>
        )}
      </section>
    </main>
  );
}
