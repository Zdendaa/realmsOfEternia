import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../state/gameStore';
import {
  countdownSeconds,
  omenFill,
  omenNews,
  omenShows,
  TREMBLE_MARK,
} from '../../render/cave/omen';

/** How long a banner stays (milliseconds). */
const NEWS_MS = 7000;
/** The meter moves in steps of this share, so it re-renders a few times a second at most. */
const STEPS = 40;

/**
 * The cave's omen, on a map with a dragon: a meter of the cave's noise (public: never
 * another player's share) with a mark where the ground trembles, a countdown once the
 * dragon stirs, and a banner for the news (the tremble, the waking, the sleep, the death).
 * It selects whole steps and seconds only, so it never re-renders per tick.
 */
export function CaveOmen() {
  const has = useGameStore((s) => s.state.cave !== undefined);
  const step = useGameStore((s) =>
    s.state.cave ? Math.round(omenFill(s.state.cave.noise) * STEPS) : 0,
  );
  const shows = useGameStore((s) => (s.state.cave ? omenShows(s.state.cave) : false));
  const mode = useGameStore((s) => s.state.cave?.dragon.mode);
  const countdown = useGameStore((s) => (s.state.cave ? countdownSeconds(s.state.cave) : null));
  const trembling = useGameStore((s) => s.state.cave?.trembling === true);
  const [news, setNews] = useState<string | null>(null);
  const seen = useRef(useGameStore.getState().state.cave);

  useEffect(() => {
    const cave = useGameStore.getState().state.cave;
    const before = seen.current;
    seen.current = cave;
    if (!before || !cave) return;
    const text = omenNews(before, cave);
    if (!text) return;
    setNews(text);
    const timer = window.setTimeout(() => setNews(null), NEWS_MS);
    return () => window.clearTimeout(timer);
  }, [mode, trembling]);

  if (!has) return null;
  const alarmed = mode === 'awake' || mode === 'returning';
  return (
    <>
      {news && (
        <div className="hud-panel cave-news" role="alert">
          {news}
        </div>
      )}
      {shows && (
        <div
          className={`hud-panel cave-omen${alarmed ? ' is-awake' : ''}`}
          role="meter"
          aria-label="Noise in the cave"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((step / STEPS) * 100)}
        >
          <span className="cave-omen-label">
            {alarmed
              ? 'The dragon is out'
              : countdown !== null
                ? `The dragon stirs ${countdown}s`
                : 'Noise in the cave'}
          </span>
          <span className="cave-omen-bar">
            <span className="cave-omen-fill" style={{ width: `${(step / STEPS) * 100}%` }} />
            <span className="cave-omen-mark" style={{ left: `${TREMBLE_MARK * 100}%` }} />
          </span>
        </div>
      )}
    </>
  );
}
