import { hasMatch } from './state/matchQuery';
import { GameBoundary } from './ui/GameBoundary';
import { LoadGame } from './ui/LoadGame';
import { MainMenu } from './ui/menu/MainMenu';

/** The main menu, until the address says which match to play. */
export function App() {
  if (!hasMatch(window.location.search)) return <MainMenu />;
  return (
    <GameBoundary>
      <LoadGame />
    </GameBoundary>
  );
}
