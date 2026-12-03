import type { IconId } from '@roe/game-data';
import type { CSSProperties } from 'react';
import { IconTile } from './IconTile';
import { InfoCard } from './InfoCard';

export interface QueuedItem {
  icon: IconId;
  name: string;
  description: string;
  label?: string | undefined;
}

interface TileQueueProps {
  /** What it is, for screen readers. */
  name: string;
  /** What is going on, e.g. "Masonry: 23 s left". */
  status: string;
  /** How far the first one is (0–1). */
  progress: number;
  /** Places in the queue. */
  limit: number;
  items: readonly QueuedItem[];
  /** What a click does, said in the tooltips. */
  cancelNote: string;
  onCancel: (index: number) => void;
}

/** A building's queue: the first one's progress and a place for each; a click cancels. */
export function TileQueue(props: TileQueueProps) {
  const { name, status, progress, limit, items, cancelNote, onCancel } = props;
  return (
    <section className="tile-queue" aria-label={name}>
      <p className="selection-meta">{status}</p>
      <div className="unit-health" aria-label="Progress">
        <span style={{ width: `${progress * 100}%` }} />
      </div>
      <ol className="tile-row" style={{ '--places': Math.max(limit, 4) } as CSSProperties}>
        {Array.from({ length: limit }, (_, index) => {
          const item = items[index];
          if (!item) return <li key={index} className="empty-tile" />;
          return (
            <li key={index}>
              <IconTile
                icon={item.icon}
                name={`Cancel ${item.name}`}
                label={item.label}
                side="left"
                onClick={() => onCancel(index)}
                tip={<InfoCard name={item.name} description={item.description} note={cancelNote} />}
              />
            </li>
          );
        })}
      </ol>
    </section>
  );
}
