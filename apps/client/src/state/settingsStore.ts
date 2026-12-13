import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from './safeStorage';

/** How fast the dev panel can run the game (times real time). */
export const GAME_SPEEDS = [1, 4, 16] as const;
export type GameSpeed = (typeof GAME_SPEEDS)[number];

/** What the player can switch in the settings, and how it starts out. */
export const DEFAULT_SETTINGS = {
  shadows: true,
  /** Fire on damaged buildings, collapse dust and ruin smoke (off: cheaper on weak GPUs). */
  fireAndSmoke: true,
  /** Pan the camera when the pointer touches a screen edge (useful on trackpads). */
  edgeScroll: true,
  /** Health bars over every unit, not only hurt and selected ones (Alt shows them too). */
  allHealthBars: false,
  showStats: false,
  /** The checklist of the first minutes of a match. */
  firstMatchGuide: true,
};
export type Setting = keyof typeof DEFAULT_SETTINGS;
export const SETTINGS = Object.keys(DEFAULT_SETTINGS) as Setting[];

/** Client-only presentation settings. Never put authoritative game state here. */
interface SettingsState extends Record<Setting, boolean> {
  toggle: (setting: Setting) => void;
  /** Development: draw the whole map as visible (fog of war off, for rendering only). */
  revealMap: boolean;
  toggleRevealMap: () => void;
  /** Development: draw the fog of war as this computer player sees it (null: your own). */
  watchSeat: string | null;
  setWatchSeat: (player: string | null) => void;
  /** Development: ticks run this many times faster than real time. */
  gameSpeed: GameSpeed;
  setGameSpeed: (speed: GameSpeed) => void;
}

/** The player's settings in `stored` (anything), the defaults for what it lacks. */
export function sanitizeSettings(stored: unknown): Record<Setting, boolean> {
  const out = { ...DEFAULT_SETTINGS };
  if (typeof stored !== 'object' || stored === null) return out;
  for (const setting of SETTINGS) {
    const value = (stored as Record<string, unknown>)[setting];
    if (typeof value === 'boolean') out[setting] = value;
  }
  return out;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      toggle: (setting) => set((s) => ({ [setting]: !s[setting] })),
      revealMap: false,
      toggleRevealMap: () => set((s) => ({ revealMap: !s.revealMap })),
      watchSeat: null,
      setWatchSeat: (watchSeat) => set({ watchSeat }),
      gameSpeed: 1,
      setGameSpeed: (gameSpeed) => set({ gameSpeed }),
    }),
    {
      name: 'roe.settings.v1',
      storage: createJSONStorage(() => safeStorage(() => window.localStorage)),
      // The development switches start over with every page.
      partialize: (s) => sanitizeSettings(s),
      merge: (saved, current) => ({ ...current, ...sanitizeSettings(saved) }),
    },
  ),
);
