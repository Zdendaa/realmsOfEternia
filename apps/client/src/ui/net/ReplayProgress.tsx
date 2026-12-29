import { useNetStore } from '../../net/session';

/** Over a rejoined match while it is run again from the start. */
export function ReplayProgress() {
  const replay = useNetStore((s) => s.replay);
  const ended = useNetStore((s) => s.ended);
  if (!replay || ended) return null;
  const percent = replay.total ? Math.floor((replay.done / replay.total) * 100) : 100;
  return (
    <div className="outcome-backdrop" role="dialog" aria-label="Rejoining">
      <section className="hud-panel outcome-panel">
        <p className="outcome-lead" role="status">
          Rejoining: catching up with the match… {percent} %
        </p>
        <progress max={100} value={percent} />
      </section>
    </div>
  );
}
