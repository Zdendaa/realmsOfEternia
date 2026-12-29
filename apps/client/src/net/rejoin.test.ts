import type { StateStorage } from 'zustand/middleware';
import { describe, expect, it } from 'vitest';
import { rejoinStore, seatKey, type RejoinEntry } from './rejoin';

function memory(): StateStorage {
  const items = new Map<string, string>();
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => void items.set(name, value),
    removeItem: (name) => void items.delete(name),
  };
}

const entry = (player: string, at: number): RejoinEntry => ({
  token: `ABCDE:${player}`,
  code: 'ABCDE',
  player,
  build: 'b',
  at,
});

describe('the remembered seat', () => {
  it('is offered to a new tab, and forgotten once the server has given it up', () => {
    const shared = memory();
    rejoinStore(shared, memory()).save(entry('p1', 1000));
    const later = rejoinStore(shared, memory());
    expect(later.find(new Set(), 2000)).toEqual(entry('p1', 1000));
    expect(later.find(new Set(), 1000 + 131_000)).toBeNull();
    expect(later.any(1000 + 131_000)).toBe(false);
  });

  it('keeps two tabs apart: each takes its own, never one that is held', () => {
    const shared = memory();
    const one = rejoinStore(shared, memory());
    const two = rejoinStore(shared, memory());
    one.save(entry('p1', 1000));
    two.save(entry('p2', 2000));
    expect(one.find(new Set(), 3000)?.player).toBe('p1');
    expect(two.find(new Set(), 3000)?.player).toBe('p2');
    expect(one.find(new Set([seatKey(entry('p1', 0))]), 3000)?.player).toBe('p2');
    one.clear(seatKey(entry('p1', 0)), 3000);
    two.clear(seatKey(entry('p2', 0)), 3000);
    expect(one.find(new Set(), 3000)).toBeNull();
  });

  it('takes a tab back to its seat once after a rematch', () => {
    const tab = memory();
    const store = rejoinStore(memory(), tab);
    expect(store.takeReturn()).toBeNull();
    store.noteReturn(entry('p2', 1000));
    expect(rejoinStore(memory(), tab).takeReturn()).toEqual(entry('p2', 1000));
    expect(store.takeReturn()).toBeNull();
  });

  it('survives storage that holds nonsense', () => {
    const shared = memory();
    void shared.setItem('roe.rejoin', 'not json');
    expect(rejoinStore(shared, memory()).find(new Set(), 1)).toBeNull();
    void shared.setItem('roe.rejoin', '{"a":{"token":1}}');
    expect(rejoinStore(shared, memory()).any(1)).toBe(false);
  });
});
