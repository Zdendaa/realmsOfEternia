import { useState } from 'react';
import { desyncReport, quitMatch, useNetStore } from '../../net/session';
import { useGameStore } from '../../state/gameStore';
import { LOCAL_PLAYER } from '../../state/matchConfig';

const TEXTS = {
  left: 'Somebody left before the match could begin.',
  lost: 'The connection to the server was lost.',
  slow: 'This computer fell too far behind, so the match goes on without you.',
  desync: 'The computers ended up with different games, so the match can’t go on.',
  mismatch: 'The computers built different worlds, so the match can’t start.',
} as const;

function download() {
  const url = URL.createObjectURL(new Blob([desyncReport()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'realms-desync.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A network match that stopped for good: why, and where to go. Nobody wins it. */
export function NetEnded() {
  const ended = useNetStore((s) => s.ended);
  const [dismissed, setDismissed] = useState(false);
  const decided = useGameStore((s) => s.state.outcome[LOCAL_PLAYER] !== undefined);
  // After victory or defeat, the friend leaving is no news.
  if (!ended || dismissed || (decided && (ended.reason === 'left' || ended.reason === 'lost'))) {
    return null;
  }
  return (
    <div className="outcome-backdrop" role="dialog" aria-label="The match has ended">
      <section className="hud-panel outcome-panel">
        <h2>Match ended</h2>
        <p className="outcome-lead">
          {TEXTS[ended.reason]}
          {ended.reason !== 'slow' && ' No winner.'}
        </p>
        {ended.reason === 'desync' && (
          <p className="outcome-lead">
            This is a bug in the game. Please download the report and keep it.
          </p>
        )}
        <div className="selection-action-row">
          {ended.reason === 'desync' && (
            <button type="button" className="selection-action" onClick={download}>
              Download report
            </button>
          )}
          <button type="button" className="selection-action" onClick={() => setDismissed(true)}>
            Keep looking
          </button>
          <button
            type="button"
            className="selection-action"
            onClick={() => void quitMatch(() => window.location.assign(window.location.pathname))}
          >
            Main menu
          </button>
        </div>
      </section>
    </div>
  );
}
