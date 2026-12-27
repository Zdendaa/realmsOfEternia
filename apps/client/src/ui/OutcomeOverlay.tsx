import { SIMULATION_TICK_RATE } from '@roe/shared';
import { EMPTY_STATS } from '@roe/sim';
import { useState } from 'react';
import { quitMatch } from '../net/session';
import { playAgain, quitToMenu } from '../state/autosave';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { NETWORKED } from '../state/matchConfig';

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * The end of the game for the local player: Victory (the map's objective met, or every
 * enemy beaten) or Defeat (their side's Town Halls lost), with the time and a few numbers. "Continue watching" closes it (the
 * game goes on, but orders are refused); "New game" reloads the page for now.
 */
export function OutcomeOverlay() {
  const outcome = useGameStore((s) => s.state.outcome[LOCAL_PLAYER]);
  const [dismissed, setDismissed] = useState(false);
  const cleared = useGameStore(
    (s) => s.world.map.mission?.objectives?.some((o) => o.type === 'clearMonsters') ?? false,
  );
  // Read once the game is decided; these don't change the panel afterwards.
  const stats = useGameStore((s) => (outcome ? s.state.stats[LOCAL_PLAYER] : undefined));
  if (!outcome) return null;
  const won = outcome.result === 'won';
  if (dismissed) {
    return <div className="hud-panel outcome-badge">{won ? 'Victory' : 'Defeat'} · watching</div>;
  }
  const numbers = stats ?? EMPTY_STATS;
  return (
    <div className="outcome-backdrop" role="dialog" aria-label={won ? 'Victory' : 'Defeat'}>
      <section className={`hud-panel outcome-panel ${won ? 'is-won' : 'is-lost'}`}>
        <h2>{won ? 'Victory' : 'Defeat'}</h2>
        <p className="outcome-lead">
          {!won
            ? 'Your Town Hall has fallen.'
            : cleared
              ? 'The skeleton camps are cleared and the horde is beaten.'
              : 'Every enemy realm has fallen.'}
        </p>
        <dl className="unit-stats outcome-stats">
          <dt>Time</dt>
          <dd>{clock(outcome.at / SIMULATION_TICK_RATE)}</dd>
          <dt>Soldiers trained</dt>
          <dd>{numbers.soldiersTrained}</dd>
          <dt>Enemies killed</dt>
          <dd>{numbers.enemiesKilled}</dd>
          <dt>Buildings lost</dt>
          <dd>{numbers.buildingsLost}</dd>
        </dl>
        <div className="selection-action-row">
          <button type="button" className="selection-action" onClick={() => setDismissed(true)}>
            Continue watching
          </button>
          {!NETWORKED && (
            <button type="button" className="selection-action" onClick={playAgain}>
              Play again
            </button>
          )}
          <button
            type="button"
            className="selection-action"
            onClick={() =>
              NETWORKED
                ? void quitMatch(() => window.location.assign(window.location.pathname))
                : quitToMenu()
            }
          >
            Main menu
          </button>
        </div>
      </section>
    </div>
  );
}
