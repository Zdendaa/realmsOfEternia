import { TECHNOLOGIES, type TechId } from '@roe/game-data';
import { useEffect, useRef, useState } from 'react';
import { useResearched } from './useResearch';

/** How long the note stays (milliseconds). */
const SHOW_MS = 6000;

/**
 * "Research complete: Masonry", for a few seconds after the local player finishes a
 * technology. What the game started with isn't announced.
 */
export function ResearchToast() {
  const done = useResearched();
  const seen = useRef(done.length);
  const [shown, setShown] = useState<TechId | null>(null);

  useEffect(() => {
    if (done.length <= seen.current) {
      seen.current = done.length;
      return;
    }
    seen.current = done.length;
    setShown(done.at(-1) ?? null);
    const timer = window.setTimeout(() => setShown(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [done]);

  if (!shown) return null;
  return (
    <div className="hud-panel research-toast" role="status">
      Research complete: <strong>{TECHNOLOGIES[shown].name}</strong>
    </div>
  );
}
