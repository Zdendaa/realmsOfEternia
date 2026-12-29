/**
 * The seat a page holds in a running match, remembered so that a reloaded or newly opened
 * page can take it back. Kept for all tabs (a closed tab comes back as another one); a
 * seat that an open page still holds is marked by a lock and not offered.
 */
import { RECONNECT_SECONDS } from '@roe/sim';
import type { StateStorage } from 'zustand/middleware';
import { safeStorage } from '../state/safeStorage';

export interface RejoinEntry {
  /** The room's reconnection token: it changes with every reconnect. */
  token: string;
  code: string;
  player: string;
  /** The build that played: another one can't run the same match. */
  build: string;
  /** When the page last held the seat. */
  at: number;
}

const KEY = 'roe.rejoin';
const MINE = 'roe.rejoin.mine';
/** For one load of this tab: go straight back to the seat (a rematch). */
const RETURN = 'roe.return';
/** The server holds a seat this long after the connection breaks; a little on top. */
const KEPT_MS = (RECONNECT_SECONDS + 10) * 1000;

export const seatKey = ({ code, player }: Pick<RejoinEntry, 'code' | 'player'>) =>
  `${KEY}.${code}.${player}`;

const isEntry = (value: unknown): value is RejoinEntry => {
  if (typeof value !== 'object' || value === null) return false;
  const { token, code, player, build, at } = value as Record<string, unknown>;
  return [token, code, player, build].every((v) => typeof v === 'string') && typeof at === 'number';
};

export function rejoinStore(shared: StateStorage, tab: StateStorage) {
  /** The seats still worth trying, by key. */
  const read = (now: number): Record<string, RejoinEntry> => {
    try {
      const all: unknown = JSON.parse((shared.getItem(KEY) as string | null) ?? '{}');
      return Object.fromEntries(
        Object.entries(all as object).filter(
          (pair): pair is [string, RejoinEntry] => isEntry(pair[1]) && now - pair[1].at < KEPT_MS,
        ),
      );
    } catch {
      return {};
    }
  };
  const write = (all: Record<string, RejoinEntry>) => void shared.setItem(KEY, JSON.stringify(all));

  return {
    save(entry: RejoinEntry) {
      write({ ...read(entry.at), [seatKey(entry)]: entry });
      void tab.setItem(MINE, seatKey(entry));
    },
    clear(key: string, now = Date.now()) {
      write(Object.fromEntries(Object.entries(read(now)).filter(([other]) => other !== key)));
    },
    /** The next load of this tab takes `entry`'s seat without asking. */
    noteReturn(entry: RejoinEntry) {
      void tab.setItem(RETURN, JSON.stringify(entry));
    },
    /** The seat this load was meant to take, once. */
    takeReturn(): RejoinEntry | null {
      const note = tab.getItem(RETURN) as string | null;
      void tab.removeItem(RETURN);
      try {
        const entry: unknown = note === null ? null : JSON.parse(note);
        return isEntry(entry) ? entry : null;
      } catch {
        return null;
      }
    },
    /** Whether anything is remembered at all, held or not. */
    any: (now = Date.now()) => Object.keys(read(now)).length > 0,
    /**
     * The seat to offer: this tab's own if it can be taken (a reload), else the newest
     * one no open page holds (`held`).
     */
    find(held: ReadonlySet<string>, now = Date.now()): RejoinEntry | null {
      const all = read(now);
      const free = Object.keys(all).filter((key) => !held.has(key));
      const mine = tab.getItem(MINE) as string | null;
      const newest = free.map((key) => all[key] as RejoinEntry).sort((a, b) => b.at - a.at)[0];
      return mine !== null && free.includes(mine) ? (all[mine] ?? null) : (newest ?? null);
    },
  };
}

export const rejoinSeats = rejoinStore(
  safeStorage(() => window.localStorage),
  safeStorage(() => window.sessionStorage),
);

/** Marks a seat as held by this page until it is released, or the page is gone. */
export function holdSeat(key: string): () => void {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  // Web Locks need a secure page; without them a second tab may be offered the seat.
  void navigator.locks?.request(key, () => held);
  return release;
}

/** The seats open pages hold. */
export async function heldSeats(): Promise<ReadonlySet<string>> {
  const state = await navigator.locks?.query();
  return new Set(state?.held?.map((lock) => lock.name ?? ''));
}
