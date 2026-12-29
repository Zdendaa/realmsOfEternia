import { useEffect } from 'react';

/** The part of the Screen Wake Lock API used here. */
export interface WakeLockHost {
  wakeLock?: {
    request: (type: 'screen') => Promise<{ released: boolean; release: () => Promise<void> }>;
  };
}

/**
 * Keeps the screen from dimming until stopped, where the browser can. The browser drops
 * the lock whenever the page is hidden, and may refuse one (low battery), so it is asked
 * for again on return and on the next tap.
 */
export function keepScreenAwake(host: WakeLockHost, page: Document): () => void {
  let lock: { released: boolean; release: () => Promise<void> } | null = null;
  let asking = false;
  let stopped = false;
  const drop = (held: { release: () => Promise<void> }) => void held.release().catch(() => {});
  const ask = () => {
    if (!host.wakeLock || asking || (lock && !lock.released) || page.visibilityState !== 'visible')
      return;
    asking = true;
    host.wakeLock
      .request('screen')
      .then(
        (granted) => {
          if (stopped) drop(granted);
          else lock = granted;
        },
        // The screen dims as it would anyway.
        () => {},
      )
      .finally(() => (asking = false));
  };
  page.addEventListener('visibilitychange', ask);
  page.addEventListener('pointerup', ask, true);
  ask();
  return () => {
    stopped = true;
    page.removeEventListener('visibilitychange', ask);
    page.removeEventListener('pointerup', ask, true);
    if (lock) drop(lock);
  };
}

export function useWakeLock(active: boolean): void {
  useEffect(() => (active ? keepScreenAwake(navigator, document) : undefined), [active]);
}
