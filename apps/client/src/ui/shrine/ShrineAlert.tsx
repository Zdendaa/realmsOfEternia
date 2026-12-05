import { useEffect, useRef, useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { shrineHoldersKey, shrineNews } from '../../state/shrines';
import { playerLabel } from './playerLabel';

/** How long the banner stays (milliseconds). */
const SHOW_MS = 8000;

/** "id:holder" pairs back into a map. */
const holdersOf = (key: string) =>
  new Map(
    key
      .split(',')
      .filter(Boolean)
      .map((pair) => {
        const [id = '', owner = ''] = pair.split(':');
        return [id, owner || null] as const;
      }),
  );

/**
 * A banner for a few seconds whenever a shrine changes hands (public news: everyone sees
 * it). Re-renders only when a holder changes, never while a bar moves.
 */
export function ShrineAlert() {
  const key = useGameStore((s) => shrineHoldersKey(s.state.shrines));
  const seen = useRef(key);
  const [news, setNews] = useState<string | null>(null);

  useEffect(() => {
    if (key === seen.current) return;
    const before = holdersOf(seen.current);
    seen.current = key;
    const changed = [...holdersOf(key)].find(([id, owner]) => (before.get(id) ?? null) !== owner);
    if (!changed) return;
    setNews(shrineNews(before.get(changed[0]) ?? null, changed[1], LOCAL_PLAYER, playerLabel));
    const timer = window.setTimeout(() => setNews(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [key]);

  if (!news) return null;
  return (
    <div className="hud-panel shrine-alert" role="status">
      {news}
    </div>
  );
}
