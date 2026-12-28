import { create } from 'zustand';

/** How long a click on a worker is answered for. */
const SHOWN_MS = 3500;

let timer: ReturnType<typeof setTimeout> | undefined;

/** What to say after a click on a building's worker; null: nothing. UI only. */
export const useWorkerHintStore = create<{ text: string | null; show: (text: string) => void }>()(
  (set) => ({
    text: null,
    show: (text) => {
      clearTimeout(timer);
      timer = setTimeout(() => set({ text: null }), SHOWN_MS);
      set({ text });
    },
  }),
);
