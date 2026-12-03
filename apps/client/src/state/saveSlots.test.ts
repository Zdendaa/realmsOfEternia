import { SAVE_VERSION } from '@roe/sim';
import { expect, it } from 'vitest';
import { createSaveSlots, MANUAL_SLOTS } from './saveSlots';

const text = (savedAt: number, version = SAVE_VERSION) => {
  const info = { name: `At ${savedAt}`, savedAt, mapName: 'Map', players: 2, tick: 10 };
  return `${JSON.stringify({ format: 'realms-of-eternia-save', version, checksum: '', info })}\n{}`;
};

function slots() {
  const items = new Map<string, string>();
  return createSaveSlots(() => ({
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => void items.delete(key),
  }));
}

it('lists the newest first and marks saves of another version', () => {
  const s = slots();
  s.write('save-1', text(5));
  s.write('auto-1', text(9, SAVE_VERSION + 1));
  s.write('save-2', 'nonsense');
  expect(s.list().map(({ id, auto, fits }) => [id, auto, fits])).toEqual([
    ['auto-1', true, false],
    ['save-1', false, true],
  ]);
});

it('writes automatic saves in turn, never over the one that is being loaded', () => {
  const s = slots();
  for (const at of [1, 2, 3]) s.write(s.nextAuto(), text(at));
  expect(s.nextAuto()).toBe('auto-1');
  expect(s.nextAuto('auto-1')).toBe('auto-2');
  expect(s.list()).toHaveLength(3);
});

it('has a limited number of places for the player’s own saves', () => {
  const s = slots();
  for (let i = 0; i < MANUAL_SLOTS; i++) s.write(s.freeSlot() ?? '', text(i));
  expect(s.freeSlot()).toBeNull();
  s.remove('save-3');
  expect(s.freeSlot()).toBe('save-3');
});

it('reports storage that is full or blocked instead of failing', () => {
  const s = createSaveSlots(() => {
    throw new Error('blocked');
  });
  expect(s.write('save-1', text(1))).toBe(false);
  expect(s.list()).toEqual([]);
});
