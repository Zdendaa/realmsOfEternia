import { useState } from 'react';
import { netGame, useNetStore } from '../../net/session';
import { LOCAL_PLAYER, MATCH } from '../../state/matchConfig';
import { seatName } from '../outcome/results';
import { useSecondsLeft } from './useSecondsLeft';

function Asked({ seconds, since }: { seconds: number; since: number }) {
  const votes = useNetStore((s) => s.vote?.votes ?? []);
  const names = useNetStore((s) => s.start?.names);
  const left = useSecondsLeft(seconds, since);
  const others = votes
    .filter((player) => player !== LOCAL_PLAYER)
    .map((player) => seatName(MATCH.setup.seats, player, LOCAL_PLAYER, names));
  return (
    <p className="outcome-lead" role="status">
      {others.length > 0 ? `${others.join(', ')} asked for a rematch. ` : ''}
      {left} s left.
    </p>
  );
}

/**
 * The vote for another match, on the result screen of a decided one. When everyone still
 * here has voted, the page loads anew into the same lobby.
 */
export function Rematch() {
  const vote = useNetStore((s) => s.vote);
  const missed = useNetStore((s) => s.missed);
  const [clicked, setClicked] = useState(false);
  if (missed) {
    return <p className="outcome-lead">The others went on to a rematch without you.</p>;
  }
  const voted = clicked || (vote?.votes.includes(LOCAL_PLAYER) ?? false);
  return (
    <>
      {vote && <Asked key={vote.since} seconds={vote.seconds} since={vote.since} />}
      <button
        type="button"
        className="selection-action setup-start"
        disabled={voted}
        onClick={() => {
          setClicked(true);
          netGame.voteRematch();
        }}
      >
        {voted ? 'Waiting for the others…' : 'Rematch'}
      </button>
    </>
  );
}
