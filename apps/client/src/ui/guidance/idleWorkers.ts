import { idleWorkerIds, nextIdle } from './idleList';
import { cameraRig } from '../../render/camera/cameraRig';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { useSelectionStore } from '../../state/selectionStore';

/**
 * Selects the next idle worker and moves the camera to it; pressed again, the one after.
 * Does nothing when nobody idles.
 */
export function selectNextIdleWorker(): void {
  const { state } = useGameStore.getState();
  const { units, selectUnits } = useSelectionStore.getState();
  const chosen = nextIdle(
    idleWorkerIds(state, LOCAL_PLAYER),
    units.length === 1 ? (units[0] ?? null) : null,
  );
  if (chosen === null) return;
  selectUnits([chosen]);
  const unit = state.units.find((u) => u.id === chosen);
  if (unit) cameraRig.current?.lookAt(unit.x, unit.z);
}
