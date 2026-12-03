import { lazy, Suspense } from 'react';
import { hasMatch } from './state/matchQuery';
import { GameBoundary } from './ui/GameBoundary';
import { SkirmishSetup } from './ui/menu/SkirmishSetup';

// Loaded only once a match is chosen: loading it creates the match's world.
const Game = lazy(() => import('./Game'));

/** The setup screen, until the address says which match to play. */
export function App() {
  if (!hasMatch(window.location.search)) return <SkirmishSetup />;
  return (
    <GameBoundary>
      <Suspense fallback={<main className="setup">Building the world…</main>}>
        <Game />
      </Suspense>
    </GameBoundary>
  );
}
