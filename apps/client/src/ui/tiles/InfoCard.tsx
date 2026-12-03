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
  /** What the seconds are, e.g. "to build". */
  action: string;
  facts?: readonly Fact[];
  /** Technologies it needs; those still missing stand out. */
  requires?: readonly TechId[];
  /** Why it can't be used right now, or what it is doing. */
  note?: ReactNode;
}

/** What a tile's tooltip says: the same layout for buildings, units and technologies. */
export function InfoCard(props: InfoCardProps) {
  const { name, description, price, action, facts = [], requires = [], note } = props;
  const done = useResearched();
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
        <p className={`info-fact ${requires.every((t) => done.includes(t)) ? '' : 'is-missing'}`}>
          <span>Requires:</span>{' '}
          {requires.map((t) => `${TECHNOLOGIES[t].name}${done.includes(t) ? ' ✓' : ''}`).join(', ')}
        </p>
      )}
      {note && <p className="info-note">{note}</p>}
    </div>
  );
}
