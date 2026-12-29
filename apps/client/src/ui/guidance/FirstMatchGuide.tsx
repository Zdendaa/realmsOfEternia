import { useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { useLocalFaction } from '../../state/localFaction';
import { useCompact } from '../../state/layout';
import { useSettingsStore } from '../../state/settingsStore';
import { guideSteps } from './guideSteps';

/**
 * A short checklist for the first minutes, with the steps ticked off as the game shows
 * them done. It never blocks anything, can be hidden (and switched back on in the
 * settings), and goes away by itself once every step is done. Selects one string of
 * "done" flags, so it re-renders only when a step changes.
 */
export function FirstMatchGuide() {
  const faction = useLocalFaction();
  const enabled = useSettingsStore((s) => s.firstMatchGuide);
  const toggle = useSettingsStore((s) => s.toggle);
  const steps = guideSteps(faction);
  const flags = useGameStore((s) =>
    steps.map((step) => (step.done(s.state, LOCAL_PLAYER) ? '1' : '0')).join(''),
  );
  // A step done once stays done, even if the building falls later.
  const [ever, setEver] = useState('');
  const merged = steps.map((_, i) => (flags[i] === '1' || ever[i] === '1' ? '1' : '0')).join('');
  if (merged !== ever) setEver(merged);
  // Compact HUD: one line until tapped.
  const compact = useCompact();
  const [open, setOpen] = useState(false);
  if (!enabled || !merged.includes('0')) return null;
  const next = merged.indexOf('0');
  return (
    <aside className="hud-panel first-guide" aria-label="First minutes">
      <header>
        {compact ? (
          <button
            type="button"
            className="selection-action"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            First minutes {open ? '▾' : '▸'}
          </button>
        ) : (
          <strong>First minutes</strong>
        )}
        <button
          type="button"
          className="selection-action"
          title="Hide the guide (Settings brings it back)"
          onClick={() => toggle('firstMatchGuide')}
        >
          Hide
        </button>
      </header>
      <ol hidden={compact && !open}>
        {steps.map((step, i) => (
          <li key={step.id} className={merged[i] === '1' ? 'is-done' : i === next ? 'is-next' : ''}>
            {(compact && step.touchText) || step.text}
          </li>
        ))}
      </ol>
    </aside>
  );
}
