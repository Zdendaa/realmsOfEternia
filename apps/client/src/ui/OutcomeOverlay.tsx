import { PLAYER_COLORS } from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { EMPTY_STATS } from '@roe/sim';
import { useState } from 'react';
import { quitMatch, useNetStore } from '../net/session';
import { playAgain, quitToMenu } from '../state/autosave';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { MATCH, NETWORKED } from '../state/matchConfig';
import { FACTION_OPTIONS } from './menu/options';
import { Rematch } from './net/Rematch';
import { matchDecided, resultRows, seatName, winnersOf } from './outcome/results';

const { seats } = MATCH.setup;

const clock = (ticks: number) => {
  const seconds = ticks / SIMULATION_TICK_RATE;
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
};

const factionName = (id: string) => FACTION_OPTIONS.find(([value]) => value === id)?.[1] ?? id;

/** The finished match: every player's side by side. */
function ResultTable() {
  const outcome = useGameStore((s) => s.state.outcome);
  const stats = useGameStore((s) => s.state.stats);
  const names = useNetStore((s) => s.start?.names);
  const rows = resultRows(seats, { outcome, stats }, LOCAL_PLAYER, names);
  const winners = winnersOf(seats, { outcome, stats }).map((player) =>
    seatName(seats, player, LOCAL_PLAYER, names),
  );
  const length = Math.max(...rows.map((row) => row.at ?? 0));
  return (
    <>
      <p className="outcome-lead">
        {winners.length > 0 ? `Winner: ${winners.join(', ')}` : 'Nobody won.'} · {clock(length)}
      </p>
      <table className="outcome-table">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Faction</th>
            <th scope="col">Team</th>
            <th scope="col">Result</th>
            <th scope="col">Soldiers trained</th>
            <th scope="col">Enemies killed</th>
            <th scope="col">Buildings lost</th>
            <th scope="col">Traded</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.seat.player} className={row.result === 'Won' ? 'is-winner' : undefined}>
              <th scope="row">
                <span
                  className="setup-swatch"
                  style={{ background: PLAYER_COLORS[row.seat.color].hex }}
                  aria-hidden="true"
                />
                {row.name}
              </th>
              <td>{factionName(row.seat.faction ?? 'human')}</td>
              <td>{row.seat.team}</td>
              <td>
                {row.result}
                {row.result !== 'Won' && row.at !== null && ` at ${clock(row.at)}`}
              </td>
              <td>{row.soldiersTrained}</td>
              <td>{row.enemiesKilled}</td>
              <td>{row.buildingsLost}</td>
              <td>{Math.round(row.worthTraded)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** The local player's own numbers, while the others still fight. */
function OwnNumbers({ at }: { at: number }) {
  const stats = useGameStore((s) => s.state.stats[LOCAL_PLAYER]) ?? EMPTY_STATS;
  return (
    <dl className="unit-stats outcome-stats">
      <dt>Time</dt>
      <dd>{clock(at)}</dd>
      <dt>Soldiers trained</dt>
      <dd>{stats.soldiersTrained}</dd>
      <dt>Enemies killed</dt>
      <dd>{stats.enemiesKilled}</dd>
      <dt>Buildings lost</dt>
      <dd>{stats.buildingsLost}</dd>
    </dl>
  );
}

/**
 * The end of the game for the local player: Victory (the map's objective met, or every
 * enemy beaten) or Defeat (their side's Town Halls lost, or they surrendered). Somebody
 * out while others still fight sees their own numbers, and everyone's once the match is
 * decided. "Continue watching" closes it (the game goes on, but orders are refused).
 */
export function OutcomeOverlay() {
  const outcome = useGameStore((s) => s.state.outcome[LOCAL_PLAYER]);
  const decided = useGameStore((s) => matchDecided(seats, s.state));
  /**
   * What the panel was showing when it was closed: the final table shows once more, and so
   * does somebody asking for a rematch.
   */
  const [dismissed, setDismissed] = useState<'early' | 'final' | 'vote' | null>(null);
  const asked = useNetStore((s) => s.vote !== null);
  const ended = useNetStore((s) => s.ended !== null);
  const cleared = useGameStore(
    (s) => s.world.map.mission?.objectives?.some((o) => o.type === 'clearMonsters') ?? false,
  );
  if (!outcome) return null;
  const won = outcome.result === 'won';
  const stage = !decided ? 'early' : asked ? 'vote' : 'final';
  if (dismissed === stage) {
    return <div className="hud-panel outcome-badge">{won ? 'Victory' : 'Defeat'} · watching</div>;
  }
  return (
    <div className="outcome-backdrop" role="dialog" aria-label={won ? 'Victory' : 'Defeat'}>
      <section className={`hud-panel outcome-panel ${won ? 'is-won' : 'is-lost'}`}>
        <h2>{won ? 'Victory' : 'Defeat'}</h2>
        <p className="outcome-lead">
          {!won
            ? outcome.by === 'surrender'
              ? 'You surrendered.'
              : 'Your Town Hall has fallen.'
            : cleared
              ? 'The skeleton camps are cleared and the horde is beaten.'
              : 'Every enemy realm is beaten.'}
        </p>
        {decided ? <ResultTable /> : <OwnNumbers at={outcome.at} />}
        {NETWORKED && decided && !ended && <Rematch />}
        <div className="selection-action-row">
          <button type="button" className="selection-action" onClick={() => setDismissed(stage)}>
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
