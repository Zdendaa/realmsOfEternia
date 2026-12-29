import { create } from 'zustand';

/** The pages of the in-game menu. */
export type MenuPage = 'main' | 'save' | 'load' | 'settings' | 'controls' | 'surrender' | 'quit';

/** The in-game menu: the page shown, or null while it is closed. UI-only. */
interface MenuState {
  page: MenuPage | null;
  show: (page: MenuPage) => void;
  close: () => void;
  /** From a page to the menu, from the menu to the game. */
  back: () => void;
}

export const useMenuStore = create<MenuState>()((set) => ({
  page: null,
  show: (page) => set({ page }),
  close: () => set({ page: null }),
  back: () => set((s) => ({ page: s.page === null || s.page === 'main' ? null : 'main' })),
}));
