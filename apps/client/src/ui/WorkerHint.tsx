import { useWorkerHintStore } from '../state/workerHintStore';

/** The answer to a click on a building's worker. */
export function WorkerHint() {
  const text = useWorkerHintStore((s) => s.text);
  if (!text) return null;
  return (
    <div className="hud-panel worker-hint" role="status">
      {text}
    </div>
  );
}
