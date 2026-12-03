import { ICON_ROOT, RESOURCES, type IconId, type ResourceId } from '@roe/game-data';
import type { ReactNode } from 'react';
import { fileUrl } from '../../assets/fileUrl';
import lock from '../icons/lock.svg';
import { RESOURCE_ICONS } from '../icons/resourceIcons';
import { Tip } from './Tip';

interface IconTileProps {
  /** A rendered icon, or `src`: any picture (the resources' SVGs). */
  icon?: IconId;
  src?: string;
  name: string;
  /** The tooltip, and on which side it opens. */
  tip: ReactNode;
  side: 'top' | 'left';
  onClick: () => void;
  /** Needs research first: grey, with a lock. */
  locked?: boolean;
  /** Can't be used right now for another reason. */
  disabled?: boolean;
  /** The first resource the stock is short of: marked in the corner. */
  short?: ResourceId | undefined;
  /** Tells apart what looks the same (the mines): a resource in the other corner. */
  badge?: ResourceId | undefined;
  /** A short text in the corner, e.g. an upgrade's tier. */
  label?: string | undefined;
  selected?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * A square button with a picture. One that can't be used stays focusable and keeps its
 * tooltip, which says why (a disabled button would get no pointer events).
 */
export function IconTile(props: IconTileProps) {
  const { icon, src, name, tip, side, onClick, locked = false, disabled = false, short } = props;
  const { badge, label, selected, className = '', children } = props;
  const blocked = locked || disabled;
  const states = [
    locked && 'is-locked',
    disabled && 'is-disabled',
    short && 'is-short',
    selected && 'is-selected',
  ];
  return (
    <Tip side={side} content={tip}>
      <button
        type="button"
        className={['icon-tile', ...states, className].filter(Boolean).join(' ')}
        aria-label={name}
        aria-pressed={selected}
        aria-disabled={blocked || undefined}
        onClick={() => {
          if (!blocked) onClick();
        }}
      >
        <img src={src ?? fileUrl(`${ICON_ROOT}/${icon}.png`)} alt="" draggable={false} />
        {badge && <img className="tile-badge" src={RESOURCE_ICONS[badge]} alt="" />}
        {label && <span className="tile-label">{label}</span>}
        {locked && <img className="tile-lock" src={lock} alt="Locked" />}
        {!locked && short && (
          <img
            className="tile-short"
            src={RESOURCE_ICONS[short]}
            alt={`Not enough ${RESOURCES[short].name.toLowerCase()}`}
          />
        )}
        {children}
      </button>
    </Tip>
  );
}
