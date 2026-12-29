import { useSyncExternalStore } from 'react';

/**
 * Phones and tablets (the main pointer is a finger) get the compact HUD; a computer keeps
 * the desktop one, however small its window.
 */
const COMPACT_QUERY = '(pointer: coarse)';

const query = () =>
  typeof window === 'undefined' ? null : (window.matchMedia?.(COMPACT_QUERY) ?? null);

function subscribe(onChange: () => void) {
  const media = query();
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

export const useCompact = () => useSyncExternalStore(subscribe, () => query()?.matches ?? false);
