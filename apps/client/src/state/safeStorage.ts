import type { StateStorage } from 'zustand/middleware';

/**
 * Browser storage that never throws: it can be blocked, full or missing (a private
 * window, cleared site data), and then the settings just aren't kept.
 */
export function safeStorage(storage: () => StateStorage): StateStorage {
  const attempt = <T>(run: () => T, fallback: T): T => {
    try {
      return run();
    } catch {
      return fallback;
    }
  };
  return {
    getItem: (name) => attempt(() => storage().getItem(name), null),
    setItem: (name, value) => attempt(() => void storage().setItem(name, value), undefined),
    removeItem: (name) => attempt(() => void storage().removeItem(name), undefined),
  };
}
