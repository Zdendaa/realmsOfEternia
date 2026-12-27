import { useNetStore } from './net/session';
import { hasMatch } from './state/matchQuery';
import { GameBoundary } from './ui/GameBoundary';
import { LoadGame } from './ui/LoadGame';
import { MainMenu } from './ui/menu/MainMenu';

/** The main menu, until the address says which match to play or a lobby's host starts one. */
export function App() {
  const networkStart = useNetStore((s) => s.start);
  if (!networkStart && !hasMatch(window.location.search)) return <MainMenu />;
  return (
    <GameBoundary>
      <LoadGame />
    </GameBoundary>
  );
}
