import { readSaveHead, SAVE_VERSION, type SaveInfo } from '@roe/sim';
import type { StateStorage } from 'zustand/middleware';

/** The saves in the browser's storage: the player's own, and the automatic ones in turn. */
export const MANUAL_SLOTS = 8;
export const AUTO_SLOTS = 3;

const ids = (kind: 'save' | 'auto', count: number) =>
  Array.from({ length: count }, (_, i) => `${kind}-${i + 1}`);
const MANUAL = ids('save', MANUAL_SLOTS);
const AUTO = ids('auto', AUTO_SLOTS);

const keyOf = (id: string) => `roe.save.${id}`;

export interface SaveSlot {
  id: string;
  auto: boolean;
  info: SaveInfo;
  /** False for a save of another version of the game: it can't be loaded. */
  fits: boolean;
}

type Store = Pick<StateStorage, 'removeItem'> & {
  getItem: (name: string) => string | null;
  setItem: (name: string, value: string) => unknown;
};

export function createSaveSlots(storage: () => Store) {
  const read = (id: string): string | null => {
    try {
      return storage().getItem(keyOf(id));
    } catch {
      return null;
    }
  };

  /** Every save, the newest first. */
  const list = (): SaveSlot[] =>
    [...MANUAL, ...AUTO]
      .flatMap((id): SaveSlot[] => {
        const head = readSaveHead(read(id) ?? '');
        if (!head) return [];
        const fits = head.version === SAVE_VERSION;
        return [{ id, auto: AUTO.includes(id), info: head.info, fits }];
      })
      .sort((a, b) => b.info.savedAt - a.info.savedAt);

  return {
    read,
    list,

    /** False when the browser can't keep it (storage full or blocked). */
    write(id: string, text: string): boolean {
      try {
        storage().setItem(keyOf(id), text);
        return true;
      } catch {
        return false;
      }
    },

    remove(id: string): void {
      try {
        storage().removeItem(keyOf(id));
      } catch {
        // Then there is nothing to remove either.
      }
    },

    /** A free place for a save of the player's own; null when all are taken. */
    freeSlot(): string | null {
      return MANUAL.find((id) => readSaveHead(read(id) ?? '') === null) ?? null;
    },

    /** Where the next automatic save goes: a free place, else over the oldest. */
    nextAuto(except?: string): string {
      const used = list().filter((slot) => slot.auto);
      const free = AUTO.find((id) => id !== except && !used.some((slot) => slot.id === id));
      return free ?? used.findLast((slot) => slot.id !== except)?.id ?? (AUTO[0] as string);
    },
  };
}

export const saveSlots = createSaveSlots(() => window.localStorage);

/** The address that loads a save. */
export const loadQuery = (id: string) => `?load=${id}`;
