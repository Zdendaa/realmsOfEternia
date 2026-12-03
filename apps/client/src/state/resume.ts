import { safeStorage } from './safeStorage';

/**
 * A refreshed page goes on with its match. Leaving a match notes, for this tab only, which
 * save holds it; the next page uses the note once, and only if it really is a refresh of
 * the same address.
 */
const KEY = 'roe.resume';
const tab = safeStorage(() => window.sessionStorage);

export const noteResume = (save: string) =>
  void tab.setItem(KEY, JSON.stringify({ search: window.location.search, save }));
export const forgetResume = () => void tab.removeItem(KEY);

/** The save `note` names, if it was written at this address. */
export function resumeFrom(note: string | null, search: string, refreshed: boolean): string | null {
  if (!refreshed || note === null) return null;
  try {
    const { search: from, save } = JSON.parse(note) as Record<string, unknown>;
    return from === search && typeof save === 'string' ? save : null;
  } catch {
    return null;
  }
}

export function takeResume(): string | null {
  const note = tab.getItem(KEY) as string | null;
  forgetResume();
  const [navigation] = performance.getEntriesByType('navigation');
  const refreshed = (navigation as PerformanceNavigationTiming | undefined)?.type === 'reload';
  return resumeFrom(note, window.location.search, refreshed);
}
