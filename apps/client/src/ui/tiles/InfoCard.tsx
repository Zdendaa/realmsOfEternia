import {
  TECHNOLOGIES,
  type Fact,
  type ResourceAmounts,
  type ResourceCost,
  type TechId,
} from '@roe/game-data';
import type { ReactNode } from 'react';
import { CostList } from '../CostList';
import { useResearched } from '../research/useResearch';

interface InfoCardProps {
  name: string;
  description: string;
  /** Absent: nothing to pay any more (researched). */
  price?: { cost: ResourceCost; stock: Readonly<ResourceAmounts>; seconds: number } | undefined;
  /** What the seconds are for, e.g. "to build". */
  action?: string;
  facts?: readonly Fact[];
  /** Technologies it needs; those still missing stand out. */
  requires?: readonly TechId[];
  /** Technologies on their way: they count as there. */
  queued?: readonly TechId[];
  /** Why it can't be used right now, or what it is doing. */
  note?: ReactNode;
}

/** What a tile's tooltip says: the same layout for buildings, units and technologies. */
export function InfoCard(props: InfoCardProps) {
  const { name, description, price, action, facts = [], requires = [], queued = [], note } = props;
  const done = useResearched();
  const stateOf = (tech: TechId) =>
    done.includes(tech) ? ' ✓' : queued.includes(tech) ? ' (in the queue)' : '';
  return (
    <div className="info-card">
      <strong className="info-name">{name}</strong>
      <p>{description}</p>
      {price && (
        <div className="info-price">
          <CostList cost={price.cost} stock={price.stock} />
          <span>
            {price.seconds} s {action}
          </span>
        </div>
      )}
      {facts.map(({ label, text }) => (
        <p key={label} className="info-fact">
          <span>{label}:</span> {text}
        </p>
      ))}
      {requires.length > 0 && (
        <p className={`info-fact ${requires.every(stateOf) ? '' : 'is-missing'}`}>
          <span>Requires:</span>{' '}
          {requires.map((t) => `${TECHNOLOGIES[t].name}${stateOf(t)}`).join(', ')}
        </p>
      )}
      {note && <p className="info-note">{note}</p>}
    </div>
  );
}
