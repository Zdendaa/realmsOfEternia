import {
  trainsOf,
  unitRequirementOf,
  UNITS,
  type BuildingId,
  type UnitDefinition,
  type UnitKind,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import {
  EMPTY_STOCK,
  missingResources,
  populationOf,
  TRAINING_QUEUE_LIMIT,
  trainingProgress,
  unitStats,
  type CommandIssue,
} from '@roe/sim';
import { useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { missingTech, useResearched } from './research/useResearch';
import { rounded } from './research/rounded';
import { ISSUE_TEXT } from './issueText';
import { IconTile } from './tiles/IconTile';
import { InfoCard } from './tiles/InfoCard';
import { TileQueue } from './tiles/TileQueue';
import { useLocalFaction } from '../state/localFaction';
import { factionWords } from '../state/factionWords';

/** Steps of the progress bar (the panel re-renders once per step, not per tick). */
const PROGRESS_STEPS = 40;

const ISSUE_MESSAGES: Partial<Record<CommandIssue, string>> = {
  queueFull: `At most ${TRAINING_QUEUE_LIMIT} in the queue.`,
  notEnoughResources: 'Not enough resources.',
  underConstruction: 'The building is not finished yet.',
  locked: 'Research it at a Library first.',
};

/**
 * The selected building's training queue as one string ("swordsman|spearman;12;9;wait"):
 * units, progress step and seconds left of the first, and whether it waits for housing. A
 * primitive, so the panel re-renders only when one of them changes.
 */
function useQueueSummary(buildingId: number) {
  return useGameStore((s) => {
    const queue = s.state.training[buildingId];
    if (!queue) return '';
    const progress = trainingProgress(queue, s.state.tick);
    const step = progress ? Math.floor((progress.done / progress.total) * PROGRESS_STEPS) : 0;
    const left = progress ? Math.ceil((progress.total - progress.done) / SIMULATION_TICK_RATE) : 0;
    const { used, capacity } = populationOf(s.state, LOCAL_PLAYER);
    const waiting = s.state.tick >= queue.readyAt && used >= capacity;
    return `${queue.queue.join('|')};${step};${left};${waiting ? 'wait' : ''}`;
  });
}

/** One unit the building trains. */
function UnitTile({ unit, onTrain }: { unit: UnitKind; onTrain: () => void }) {
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const research = useGameStore((s) => s.state.research);
  const done = useResearched();
  const { name, description, cost }: UnitDefinition = UNITS[unit];
  const requires = unitRequirementOf(unit);
  const seconds = rounded(unitStats(research, LOCAL_PLAYER, unit).trainTime);
  return (
    <IconTile
      icon={`units/${unit}`}
      name={name}
      side="left"
      locked={missingTech(done, requires) !== null}
      short={missingResources(stock, cost)[0]}
      onClick={onTrain}
      tip={
        <InfoCard
          name={name}
          description={description}
          price={{ cost, stock, seconds }}
          action="to train"
          requires={requires ? [requires] : []}
        />
      }
    />
  );
}

/**
 * Training at the player's own barracks, archery range or siege workshop: the queue with
 * the first unit's progress, and a tile per unit it trains. Clicking a queued unit cancels
 * it (refunded).
 */
export function TrainingPanel({ buildingId, type }: { buildingId: number; type: BuildingId }) {
  const faction = useLocalFaction();
  const dispatch = useGameStore((s) => s.dispatch);
  const [units = '', step = '0', left = '0', waiting = ''] = useQueueSummary(buildingId).split(';');
  const [rejected, setRejected] = useState<CommandIssue | null>(null);
  const queue = units ? (units.split('|') as UnitKind[]) : [];

  const train = (unit: UnitKind) => {
    const check = dispatch({ type: 'trainUnit', buildingId, unit });
    setRejected(check.ok ? null : (check.issues[0] ?? null));
  };
  const cancel = (index: number) => {
    dispatch({ type: 'cancelTraining', buildingId, index });
    setRejected(null);
  };

  return (
    <div className="training">
      <TileQueue
        name="Training queue"
        status={queue[0] ? `${UNITS[queue[0]].name}: ${left} s left` : 'Nobody in training'}
        progress={Number(step) / PROGRESS_STEPS}
        limit={TRAINING_QUEUE_LIMIT}
        items={queue.map((unit) => ({
          icon: `units/${unit}`,
          name: UNITS[unit].name,
          description: UNITS[unit].description,
        }))}
        cancelNote="Click to cancel (refunded)."
        onCancel={cancel}
      />
      {waiting && (
        <p className="selection-issue">
          Waiting for housing: build a {factionWords(faction).house}.
        </p>
      )}
      <p className="selection-meta">Train</p>
      <div className="tile-row">
        {trainsOf(type).map((unit) => (
          <UnitTile key={unit} unit={unit} onTrain={() => train(unit)} />
        ))}
      </div>
      {rejected && (
        <p className="selection-issue">{ISSUE_MESSAGES[rejected] ?? ISSUE_TEXT[rejected]}</p>
      )}
    </div>
  );
}
