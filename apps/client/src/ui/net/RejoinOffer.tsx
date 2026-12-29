import { VERSIONS } from '../../net/config';
import type { RejoinEntry } from '../../net/rejoin';
import { abandonGame, rejoinGame, useNetStore } from '../../net/session';

/** The first screen when this browser left a friend match that may still be running. */
export function RejoinOffer({ entry, onDone }: { entry: RejoinEntry; onDone: () => void }) {
  const phase = useNetStore((s) => s.phase);
  const waking = useNetStore((s) => s.waking);
  const problem = useNetStore((s) => s.problem);
  /** The server has given the seat away: only the way on is left. */
  const gone = useNetStore((s) => s.seatLost);
  const outdated = entry.build !== VERSIONS.build;
  const busy = phase !== 'idle';

  const abandon = () => {
    void abandonGame(entry);
    onDone();
  };

  return (
    <main className="setup">
      <section className="hud-panel setup-panel">
        <h1>Realms of Eternia</h1>
        <h2>Your match with a friend is still open</h2>
        {outdated ? (
          <p>The game has been updated since, so this page can’t go on with that match.</p>
        ) : (
          <p>
            Game {entry.code}. The others wait up to 2 minutes, then you are counted as defeated.
          </p>
        )}
        {busy && (
          <p role="status">
            {waking ? 'Waking the server… this can take a minute.' : 'Rejoining…'}
          </p>
        )}
        {!busy && problem && (
          <p className="setup-issue" role="alert">
            {problem}
          </p>
        )}
        <div className="setup-actions">
          {!outdated && !gone && (
            <button
              type="button"
              className="selection-action setup-start"
              disabled={busy}
              onClick={() => void rejoinGame(entry)}
            >
              Rejoin match
            </button>
          )}
          <button type="button" className="selection-action" disabled={busy} onClick={abandon}>
            {gone ? 'Main menu' : 'Give up the match'}
          </button>
        </div>
      </section>
    </main>
  );
}
