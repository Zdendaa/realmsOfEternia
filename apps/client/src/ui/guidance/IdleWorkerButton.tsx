import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { idleWorkerIds } from './idleList';
import { selectNextIdleWorker } from './idleWorkers';
import { useLocalFaction } from '../../state/localFaction';
import { factionWords } from '../../state/factionWords';

/**
 * Next to the resources: how many serfs have nothing to do, and a click (or the "."
 * key) that takes you to the next one. Selects a count, so it re-renders only when the
 * number changes.
 */
export function IdleWorkerButton() {
  const { Serfs } = factionWords(useLocalFaction());
  const idle = useGameStore((s) => idleWorkerIds(s.state, LOCAL_PLAYER).length);
  if (idle === 0) return null;
  return (
    <li className="idle-workers">
      <button
        type="button"
        className="selection-action"
        title={`${Serfs} with nothing to do. Click, or press . (period), to select the next one.`}
        onClick={selectNextIdleWorker}
      >
        {idle} idle
      </button>
    </li>
  );
}
