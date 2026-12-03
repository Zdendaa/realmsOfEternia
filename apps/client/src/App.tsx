import { lazy, Suspense } from 'react';
import { hasMatch } from './state/matchQuery';
import { GameBoundary } from './ui/GameBoundary';
import { MainMenu } from './ui/menu/MainMenu';

// Loaded only once a match is chosen: loading it creates the match's world.
const Game = lazy(() => import('./Game'));

/** The main menu, until the address says which match to play. */
export function App() {
  if (!hasMatch(window.location.search)) return <MainMenu />;
  return (
    <GameBoundary>
      <Suspense fallback={<main className="setup">Building the world…</main>}>
        <Game />
      </Suspense>
    </GameBoundary>
  );
}
