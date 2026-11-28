import {
  BUILDINGS,
  prerequisitesOf,
  RESEARCH_RULES,
  TECHNOLOGIES,
  UNITS,
  unlocksOf,
  type TechBranch,
  type TechId,
} from '@roe/game-data';
import type { EntityId } from '@roe/shared';
import {
  EMPTY_STOCK,
  missingResources,
  researchOf,
  researchProgress,
  type CommandIssue,
} from '@roe/sim';
import { useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { CostList } from '../CostList';
import { LIBRARY_SLOTS, slotState, type LibrarySlot } from './librarySlots';
import { LockNote } from './LockNote';
import { useResearched } from './useResearch';

/** Steps of the progress bar (the panel re-renders once per step, not per tick). */
const PROGRESS_STEPS = 40;

const BRANCHES: readonly [TechBranch, string][] = [
  ['military', 'Military'],
  ['defense', 'Defense'],
  ['economy', 'Economy'],
];

const MESSAGES: Partial<Record<CommandIssue, string>> = {
  researchQueueFull: `At most ${RESEARCH_RULES.queueLimit} in the queue.`,
  needsResearch: 'Research what it needs first.',
  notEnoughResources: 'Not enough resources.',
  gameOver: 'The game is over.',
};

/** "Siege Workshop, Battering Ram": what researching `tech` makes available. */
function unlockList(tech: TechId): string {
  const { buildings, units } = unlocksOf(tech);
  return [...buildings.map((b) => BUILDINGS[b].name), ...units.map((u) => UNITS[u].name)].join(
    ', ',
  );
}

/** The queue and the first one's progress step as "masonry|engineering;12". */
function useQueueSummary() {
  return useGameStore((s) => {
    const research = researchOf(s.state.research, LOCAL_PLAYER);
    const progress = researchProgress(research, s.state.tick);
    const step = progress ? Math.floor((progress.done / progress.total) * PROGRESS_STEPS) : 0;
    return `${research.queue.join('|')};${step}`;
  });
}

/**
 * Research at the player's own Library: every technology by branch, an upgrade series as
 * its next tier (researched, in the queue, available with its cost and time, or what it
 * still needs), and the queue with
 * the first one's progress. Clicking a queued one cancels it, and what needs it.
 */
export function LibraryPanel({ buildingId }: { buildingId: EntityId }) {
  const dispatch = useGameStore((s) => s.dispatch);
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const done = useResearched();
  const [units = '', step = '0'] = useQueueSummary().split(';');
  const queue = units ? (units.split('|') as TechId[]) : [];
  const [rejected, setRejected] = useState<CommandIssue | null>(null);
  const full = queue.length >= RESEARCH_RULES.queueLimit;

  const research = (tech: TechId) => {
    const check = dispatch({ type: 'startResearch', buildingId, tech });
    setRejected(check.ok ? null : (check.issues[0] ?? null));
  };
  const cancel = (index: number) => {
    dispatch({ type: 'cancelResearch', buildingId, index });
    setRejected(null);
  };

  const row = (slot: LibrarySlot) => {
    const { tech, have } = slotState(slot, done, queue);
    const definition = TECHNOLOGIES[tech];
    const known = (t: TechId) => done.includes(t) || queue.includes(t);
    const missing = prerequisitesOf(tech).find((t) => !known(t));
    const unlocks = unlockList(tech);
    const researched = done.includes(tech);
    const queued = queue.includes(tech);
    let action;
    if (researched) action = <span className="research-state">Researched</span>;
    else if (queued) action = <span className="research-state">In the queue</span>;
    else if (missing) action = <LockNote tech={missing} />;
    else {
      action = (
        <span className="research-price">
          <CostList cost={definition.cost} stock={stock} />
          <span className="training-time">{definition.researchTime} s</span>
        </span>
      );
    }
    const available = !researched && !queued && !missing;
    return (
      <div key={slot[0]} className={`research-row ${researched ? 'is-done' : ''}`}>
        <div className="selection-action-row">
          <button
            type="button"
            className="selection-action"
            disabled={!available || full || missingResources(stock, definition.cost).length > 0}
            onClick={() => research(tech)}
            title={definition.description}
          >
            {definition.name}
          </button>
          {action}
        </div>
        {!researched && !queued && (
          <p className="upgrade-description">
            {unlocks ? `Unlocks: ${unlocks}` : definition.description}
            {have && ` You have ${TECHNOLOGIES[have].name}.`}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="training library">
      {queue.length > 0 && (
        <>
          <p className="selection-meta">Researching</p>
          <ol className="training-queue" aria-label="Research queue">
            {queue.map((tech, index) => (
              <li key={tech}>
                <button
                  type="button"
                  onClick={() => cancel(index)}
                  title={`Cancel ${TECHNOLOGIES[tech].name} (refunded, with what needs it)`}
                >
                  {TECHNOLOGIES[tech].name}
                  {index === 0 && (
                    <span
                      className="training-progress"
                      style={{ width: `${(Number(step) / PROGRESS_STEPS) * 100}%` }}
                    />
                  )}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {BRANCHES.map(([branch, title]) => {
        const slots = LIBRARY_SLOTS.filter(
          (slot) => TECHNOLOGIES[slot[0] as TechId].branch === branch,
        );
        if (slots.length === 0) return null;
        return (
          <section key={branch} className="research-branch" aria-label={title}>
            <p className="selection-meta">{title}</p>
            {slots.map(row)}
          </section>
        );
      })}
      {rejected && <p className="selection-issue">{MESSAGES[rejected] ?? rejected}</p>}
    </div>
  );
}
