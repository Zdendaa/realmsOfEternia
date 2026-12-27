import type { PlayerId } from '@roe/shared';
import { useEffect, useState } from 'react';
import { netGame, useNetStore } from '../../net/session';
import { LOCAL_PLAYER } from '../../state/matchConfig';

const who = (player: PlayerId | undefined) => (player === LOCAL_PLAYER ? 'You' : 'Your friend');

/** Seconds left of a countdown that started at `since`, redrawn every second. */
function useSecondsLeft(seconds: number, since: number) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.round(seconds - (now - since) / 1000));
}

function Dropped({ seconds, since }: { seconds: number; since: number }) {
  const left = useSecondsLeft(seconds, since);
  return (
    <>
      Your friend’s connection broke. Waiting for them: {left} s. After that the match ends with no
      winner.
    </>
  );
}

/** Why a network match stands still, if it does. */
export function NetStatus() {
  const going = useNetStore((s) => s.going);
  const hold = useNetStore((s) => s.hold);
  const connected = useNetStore((s) => s.connected);
  const ended = useNetStore((s) => s.ended);
  if (ended) return null;
  if (!going || !connected || hold) {
    return (
      <div className="hud-panel net-status" role="status">
        {!connected ? (
          'Connection lost. Reconnecting…'
        ) : !going ? (
          'Waiting for your friend to load…'
        ) : hold?.kind === 'dropped' ? (
          <Dropped key={hold.since} seconds={hold.seconds} since={hold.since} />
        ) : hold?.kind === 'paused' ? (
          <>
            {who(hold.by)} paused the game.{' '}
            <button
              type="button"
              className="selection-action"
              onClick={() => netGame.setPaused(false)}
            >
              Resume
            </button>
          </>
        ) : hold?.player === LOCAL_PLAYER ? (
          'Catching up…'
        ) : (
          'Waiting for your friend’s computer to catch up…'
        )}
      </div>
    );
  }
  return null;
}
