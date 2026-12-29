import type { ReactNode } from 'react';
import { useInputStore } from '../state/inputStore';
import { useCompact } from '../state/layout';

/**
 * The selection panel's frame. In the compact HUD its title folds it: folded, it keeps
 * the health bar and a hero's abilities. Units start folded (they are selected to be
 * moved), buildings open (they are selected for their actions).
 */
export function SelectionFrame(props: {
  kind: 'units' | 'building';
  title: string;
  children: ReactNode;
}) {
  const { kind, title, children } = props;
  const compact = useCompact();
  const key = kind === 'units' ? 'unitsFolded' : 'buildingFolded';
  const folded = useInputStore((s) => s[key]);
  return (
    <section
      className={`hud-panel selection-panel ${compact && folded ? 'is-folded' : ''}`}
      aria-label="Selection"
    >
      {compact ? (
        <button
          type="button"
          className="sheet-head"
          aria-expanded={!folded}
          onClick={() => useInputStore.setState({ [key]: !folded })}
        >
          <h2>{title}</h2>
          <span aria-hidden="true">{folded ? '▸' : '▾'}</span>
        </button>
      ) : (
        <h2>{title}</h2>
      )}
      {children}
    </section>
  );
}
