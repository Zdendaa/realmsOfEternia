import type { PlayerId } from '@roe/shared';
import { useEffect, useState } from 'react';
import { netGame, useNetStore } from '../../net/session';
import { useGameStore } from '../../state/gameStore';
import { LOCAL_PLAYER, MATCH } from '../../state/matchConfig';
import { seatName } from '../outcome/results';
import { useSecondsLeft } from './useSecondsLeft';

// The names are in place before anything of a match is drawn.
const who = (player: PlayerId) =>
  seatName(MATCH.setup.seats, player, LOCAL_PLAYER, useNetStore.getState().start?.names);
/** How long the news of a player leaving stays up. */
const NEWS_MS = 8000;

function Dropped({ player, seconds, since }: { player: PlayerId; seconds: number; since: number }) {
  const left = useSecondsLeft(seconds, since);
  return (
    <>
      {who(player)}: connection broke. Waiting {left} s for them to come back. After that they are
      counted as defeated and the match goes on.
    </>
  );
}

function Paused({ by, seconds, since }: { by: PlayerId; seconds?: number; since: number }) {
  const left = useSecondsLeft(seconds ?? 0, since);
  return (
    <>
      {who(by)} paused the game{seconds === undefined ? '.' : ` for up to ${left} s.`}{' '}
      <button type="button" className="selection-action" onClick={() => netGame.setPaused(false)}>
        Resume
      </button>
    </>
  );
}

/** That somebody left the match, for a moment. */
function Left({ player, since }: { player: PlayerId; since: number }) {
  const won = useGameStore((s) => s.state.outcome[player]?.result === 'won');
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), since + NEWS_MS - Date.now());
    return () => clearTimeout(timer);
  }, [since]);
  if (!shown) return null;
  return (
    <div className="hud-panel net-status" role="status">
      {who(player)} left the match{won ? '.' : ' and is counted as defeated.'}
    </div>
  );
}

/** Why a network match stands still, if it does. */
export function NetStatus() {
  const going = useNetStore((s) => s.going);
  const hold = useNetStore((s) => s.hold);
  const connected = useNetStore((s) => s.connected);
  const ended = useNetStore((s) => s.ended);
  const gone = useNetStore((s) => s.gone);
  const replaying = useNetStore((s) => s.replay !== null);
  const missed = useNetStore((s) => s.missed);
  // This page's own replay has its own screen (`ReplayProgress`).
  // Gone from the room for good: there is nothing left to wait for.
  if (ended || replaying || missed) return null;
  if (!going || !connected || hold) {
    return (
      <div className="hud-panel net-status" role="status">
        {!connected ? (
          'Connection lost. Reconnecting…'
        ) : !going ? (
          'Waiting for the others to load…'
        ) : hold?.kind === 'dropped' ? (
          <Dropped
            key={hold.since}
            player={hold.player}
            seconds={hold.seconds}
            since={hold.since}
          />
        ) : hold?.kind === 'paused' ? (
          <Paused key={hold.since} by={hold.by} seconds={hold.seconds} since={hold.since} />
        ) : hold?.kind === 'rejoining' ? (
          `${who(hold.player)}: rejoining and catching up…`
        ) : !hold || hold.player === LOCAL_PLAYER ? (
          'Catching up…'
        ) : (
          `Waiting for ${who(hold.player)}’s computer to catch up…`
        )}
      </div>
    );
  }
  return gone && <Left key={gone.since} player={gone.player} since={gone.since} />;
}
