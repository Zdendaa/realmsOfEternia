import { create } from 'zustand';

/** How fast the dev panel can run the game (times real time). */
export const GAME_SPEEDS = [1, 4, 16] as const;
export type GameSpeed = (typeof GAME_SPEEDS)[number];

/** Client-only presentation settings. Never put authoritative game state here. */
interface SettingsState {
  shadows: boolean;
  showStats: boolean;
  /** Pan the camera when the pointer touches a screen edge (useful on trackpads). */
  edgeScroll: boolean;
  /** Health bars over every unit, not only hurt and selected ones (Alt shows them too). */
  allHealthBars: boolean;
  /** Fire on damaged buildings, collapse dust and ruin smoke (off: cheaper on weak GPUs). */
  fireAndSmoke: boolean;
  toggleFireAndSmoke: () => void;
  /** Development: draw the whole map as visible (fog of war off, for rendering only). */
  revealMap: boolean;
  /** Development: draw the fog of war as this computer player sees it (null: your own). */
  watchSeat: string | null;
  setWatchSeat: (player: string | null) => void;
  /** Development: ticks run this many times faster than real time. */
  gameSpeed: GameSpeed;
  setGameSpeed: (speed: GameSpeed) => void;
  toggleShadows: () => void;
  toggleStats: () => void;
  toggleEdgeScroll: () => void;
  toggleAllHealthBars: () => void;
  toggleRevealMap: () => void;
}

export const useSettingsStore = create<SettingsState>()((set) => ({
  shadows: true,
  showStats: false,
  edgeScroll: true,
  allHealthBars: false,
  fireAndSmoke: true,
  toggleFireAndSmoke: () => set((state) => ({ fireAndSmoke: !state.fireAndSmoke })),
  revealMap: false,
  watchSeat: null,
  setWatchSeat: (watchSeat) => set({ watchSeat }),
  gameSpeed: 1,
  setGameSpeed: (gameSpeed) => set({ gameSpeed }),
  toggleShadows: () => set((state) => ({ shadows: !state.shadows })),
  toggleStats: () => set((state) => ({ showStats: !state.showStats })),
  toggleEdgeScroll: () => set((state) => ({ edgeScroll: !state.edgeScroll })),
  toggleAllHealthBars: () => set((state) => ({ allHealthBars: !state.allHealthBars })),
  toggleRevealMap: () => set((state) => ({ revealMap: !state.revealMap })),
}));
