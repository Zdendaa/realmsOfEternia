import { useEffect, useState } from 'react';
import { SERVER_URL } from './net/config';
import { heldSeats, rejoinSeats, type RejoinEntry } from './net/rejoin';
import { useNetStore } from './net/session';
import { hasMatch } from './state/matchQuery';
import { GameBoundary } from './ui/GameBoundary';
import { LoadGame } from './ui/LoadGame';
import { MainMenu } from './ui/menu/MainMenu';
import { RejoinOffer } from './ui/net/RejoinOffer';

/**
 * The seat of a network match this browser can take back: undefined while being looked up.
 */
function useRejoinOffer() {
  const [offer, setOffer] = useState<RejoinEntry | null | undefined>(() =>
    // Not while a page is already on its way back into a rematch.
    SERVER_URL && useNetStore.getState().phase === 'idle' && rejoinSeats.any() ? undefined : null,
  );
  // Back in a lobby: whatever was offered is settled.
  const inLobby = useNetStore((s) => s.phase === 'lobby');
  if (inLobby && offer !== null) setOffer(null);
  useEffect(() => {
    if (offer !== undefined) return;
    void heldSeats().then((held) => setOffer(rejoinSeats.find(held)));
  }, [offer]);
  return [offer, () => setOffer(null)] as const;
}

/**
 * The main menu, until the address says which match to play or a lobby's host starts one.
 * A match left by a reload or a closed tab is offered before either.
 */
export function App() {
  const networkStart = useNetStore((s) => s.start);
  const [offer, decline] = useRejoinOffer();
  if (!networkStart && offer !== null) {
    return offer ? <RejoinOffer entry={offer} onDone={decline} /> : null;
  }
  if (!networkStart && !hasMatch(window.location.search)) return <MainMenu />;
  return (
    <GameBoundary>
      <LoadGame />
    </GameBoundary>
  );
}
