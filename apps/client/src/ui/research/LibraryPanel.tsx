import {
  prerequisitesOf,
  RESEARCH_RULES,
  techIconOf,
  TECHNOLOGIES,
  type TechBranch,
  type TechId,
  type TechnologyDefinition,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId } from '@roe/shared';
import {
  EMPTY_STOCK,
  missingResources,
  researchOf,
  researchProgress,
  type CommandIssue,
} from '@roe/sim';
import { useState } from 'react';
import { useLocalFaction } from '../../state/localFaction';
import { factionTechFacts } from '../tiles/factionFacts';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { ISSUE_TEXT } from '../issueText';
import { IconTile } from '../tiles/IconTile';
import { InfoCard } from '../tiles/InfoCard';
import { TileQueue } from '../tiles/TileQueue';
import {
  laterTierNeeds,
  librarySlotsOf,
  slotState,
  techStatus,
  type LibrarySlot,
} from './librarySlots';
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

const TIERS = ['I', 'II', 'III', 'IV', 'V'];

/** "II" for the second of a series of upgrades. */
function tierOf(tech: TechId): string | undefined {
  const { series }: TechnologyDefinition = TECHNOLOGIES[tech];
  return series && TIERS[series.tier - 1];
}

/** The queue, the first one's progress step and its seconds left as "masonry|engineering;12;31". */
function useQueueSummary() {
  return useGameStore((s) => {
    const research = researchOf(s.state.research, LOCAL_PLAYER);
    const progress = researchProgress(research, s.state.tick);
    if (!progress) return '';
    const { done, total } = progress;
    const step = Math.floor((done / total) * PROGRESS_STEPS);
    return `${research.queue.join('|')};${step};${Math.ceil((total - done) / SIMULATION_TICK_RATE)}`;
  });
}

/** A technology, or a series of upgrades as its next tier. */
function TechTile(props: {
  slot: LibrarySlot;
  queue: readonly TechId[];
  onResearch: (tech: TechId) => void;
}) {
  const faction = useLocalFaction();
  const { slot, queue, onResearch } = props;
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const done = useResearched();
  const { tech, have } = slotState(slot, done, queue);
  const status = techStatus(tech, done, queue);
  const { name, description, cost, researchTime } = TECHNOLOGIES[tech];
  const open = status === 'available' || status === 'locked';
  // An earlier tier on its way, while the tile already offers the next one.
  const busy = slot.find((t) => queue.includes(t) && t !== tech);
  const notes = {
    available: busy
      ? `${TECHNOLOGIES[busy].name} is in the queue.`
      : have && `You have ${TECHNOLOGIES[have].name}.`,
    locked: undefined,
    queued: 'In the queue.',
    researching: 'Being researched.',
    done: 'Researched.',
  };
  // A series that needs another branch later says so already on the tier in front.
  const later = open && tech !== slot.at(-1) ? laterTierNeeds(slot).join('. ') : '';
  const note = [notes[status], later && `${later}.`].filter(Boolean).join(' ') || undefined;
  return (
    <IconTile
      icon={techIconOf(tech)}
      name={name}
      label={tierOf(tech)}
      side="left"
      className={`is-${status} ${busy ? 'is-queued' : ''}`}
      locked={status === 'locked'}
      disabled={!open}
      short={status === 'available' ? missingResources(stock, cost)[0] : undefined}
      onClick={() => onResearch(tech)}
      tip={
        <InfoCard
          name={name}
          description={description}
          price={open ? { cost, stock, seconds: researchTime } : undefined}
          action="to research"
          facts={factionTechFacts(faction, tech)}
          requires={open ? prerequisitesOf(tech) : []}
          queued={queue}
          note={note}
        />
      }
    />
  );
}

/**
 * Research at the player's own Library: the queue on top, then every technology by branch
 * as a tile whose look says whether it is locked, available, on its way or researched.
 */
export function LibraryPanel({ buildingId }: { buildingId: EntityId }) {
  const dispatch = useGameStore((s) => s.dispatch);
  const faction = useLocalFaction();
  const [techs = '', step = '0', left = '0'] = useQueueSummary().split(';');
  const queue = techs ? (techs.split('|') as TechId[]) : [];
  const [rejected, setRejected] = useState<CommandIssue | null>(null);

  const research = (tech: TechId) => {
    const check = dispatch({ type: 'startResearch', buildingId, tech });
    setRejected(check.ok ? null : (check.issues[0] ?? null));
  };
  const cancel = (index: number) => {
    dispatch({ type: 'cancelResearch', buildingId, index });
    setRejected(null);
  };

  return (
    <div className="training library">
      <TileQueue
        name="Research queue"
        status={queue[0] ? `${TECHNOLOGIES[queue[0]].name}: ${left} s left` : 'Nothing in research'}
        progress={Number(step) / PROGRESS_STEPS}
        limit={RESEARCH_RULES.queueLimit}
        items={queue.map((tech) => ({
          icon: techIconOf(tech),
          name: TECHNOLOGIES[tech].name,
          description: TECHNOLOGIES[tech].description,
          label: tierOf(tech),
        }))}
        cancelNote="Click to cancel it and what needs it (refunded)."
        onCancel={cancel}
      />
      {BRANCHES.map(([branch, title]) => (
        <section key={branch} aria-label={title}>
          <p className="selection-meta">{title}</p>
          <div className="tile-row">
            {librarySlotsOf(faction)
              .filter((slot) => TECHNOLOGIES[slot[0] as TechId].branch === branch)
              .map((slot) => (
                <TechTile key={slot[0]} slot={slot} queue={queue} onResearch={research} />
              ))}
          </div>
        </section>
      ))}
      {rejected && <p className="selection-issue">{MESSAGES[rejected] ?? ISSUE_TEXT[rejected]}</p>}
    </div>
  );
}
