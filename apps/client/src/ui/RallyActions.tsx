import { clearRally, startRally } from '../input/rally';
import { useCommandModeStore } from '../state/commandModeStore';
import { useGameStore } from '../state/gameStore';
import { useCompact } from '../state/layout';

/** Where the units of the player's own building go: set or clear the rally point. */
export function RallyActions({ buildingId }: { buildingId: number }) {
  const set = useGameStore((s) => s.state.rallies?.[buildingId] !== undefined);
  const waiting = useCommandModeStore((s) => s.mode === 'rally');
  const compact = useCompact();
  return (
    <>
      <div className="selection-action-row">
        <button
          type="button"
          className={`selection-action ${waiting ? 'is-active' : ''}`}
          aria-pressed={waiting}
          onClick={() => (waiting ? useCommandModeStore.getState().setMode(null) : startRally())}
        >
          Set rally point{compact ? '' : ' (T)'}
        </button>
        {set && (
          <button type="button" className="selection-action" onClick={() => clearRally(buildingId)}>
            Clear
          </button>
        )}
      </div>
      {waiting && (
        <p className="selection-meta">
          {compact ? 'Tap' : 'Click'} the map: ground, a tree, a rock or your building.
        </p>
      )}
    </>
  );
}
