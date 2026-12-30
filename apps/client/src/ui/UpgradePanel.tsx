import {
  BUILDINGS,
  buildingRequirementOf,
  FACTIONS,
  upgradesOf,
  type BuildingId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId } from '@roe/shared';
import { EMPTY_STOCK, missingResources, type CommandIssue } from '@roe/sim';
import { useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { useLocalFaction } from '../state/localFaction';
import { factionBuildingFacts } from './tiles/factionFacts';
import { missingTech, useResearched } from './research/useResearch';
import { ISSUE_TEXT } from './issueText';
import { IconTile } from './tiles/IconTile';
import { InfoCard } from './tiles/InfoCard';

/** Steps of the progress bar (the panel re-renders once per step, not per tick). */
const PROGRESS_STEPS = 40;

const MESSAGES: Partial<Record<CommandIssue, string>> = {
  upgrading: 'The tower is already being upgraded.',
  locked: 'Research it at a Library first.',
  notEnoughResources: 'Not enough resources.',
  gameOver: 'The game is over.',
};

/** The running upgrade as "type;step;seconds left", or an empty string. */
function useUpgradeSummary(buildingId: EntityId) {
  return useGameStore((s) => {
    const upgrade = s.state.upgrades[buildingId];
    if (!upgrade) return '';
    const total = upgrade.readyAt - upgrade.startedAt;
    const done = Math.min(total, s.state.tick - upgrade.startedAt);
    const left = Math.ceil((total - done) / SIMULATION_TICK_RATE);
    return `${upgrade.to};${Math.floor((done / total) * PROGRESS_STEPS)};${left}`;
  });
}

/**
 * Upgrading the player's own finished tower: a tile per choice, or the running upgrade with its progress and a cancel button.
 */
export function UpgradePanel({ buildingId, type }: { buildingId: EntityId; type: BuildingId }) {
  const dispatch = useGameStore((s) => s.dispatch);
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const summary = useUpgradeSummary(buildingId);
  const done = useResearched();
  const faction = useLocalFaction();
  const [rejected, setRejected] = useState<CommandIssue | null>(null);

  if (summary) {
    const [to = '', step = '0', left = '0'] = summary.split(';');
    return (
      <div className="training">
        <p className="selection-meta">
          Upgrading to {BUILDINGS[to as BuildingId].name}: {left} s. It doesn’t shoot meanwhile.
        </p>
        <div className="unit-health" aria-label="Upgrade progress">
          <span style={{ width: `${(Number(step) / PROGRESS_STEPS) * 100}%` }} />
        </div>
        <button
          type="button"
          className="selection-action"
          onClick={() => dispatch({ type: 'cancelUpgrade', buildingId })}
        >
          Cancel (refunded)
        </button>
      </div>
    );
  }

  // Only what the faction can build: the Orcs' Wooden Tower has no Stone Tower to become.
  const choices = upgradesOf(type).filter((to) =>
    (FACTIONS[faction].buildings as readonly string[]).includes(to),
  );
  if (choices.length === 0) return null;
  return (
    <div className="training">
      <p className="selection-meta">Upgrade</p>
      <div className="tile-row">
        {choices.map((to) => {
          const { name, description, cost, buildTime } = BUILDINGS[to];
          const requires = buildingRequirementOf(to);
          return (
            <IconTile
              key={to}
              icon={`buildings/${to}`}
              name={name}
              side="left"
              locked={missingTech(done, requires) !== null}
              short={missingResources(stock, cost)[0]}
              onClick={() => {
                const check = dispatch({ type: 'upgradeTower', buildingId, to });
                setRejected(check.ok ? null : (check.issues[0] ?? null));
              }}
              tip={
                <InfoCard
                  name={name}
                  description={description}
                  price={{ cost, stock, seconds: buildTime }}
                  action="to upgrade"
                  facts={factionBuildingFacts(faction, to)}
                  requires={requires ? [requires] : []}
                />
              }
            />
          );
        })}
      </div>
      {rejected && <p className="selection-issue">{MESSAGES[rejected] ?? ISSUE_TEXT[rejected]}</p>}
    </div>
  );
}
