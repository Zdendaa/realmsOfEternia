import { expect, it } from 'vitest';
import { tapAction, type Tap } from './tapAction';

const tap: Tap = {
  ownUnit: false,
  ownBuilding: false,
  units: true,
  adding: false,
  intent: 'move',
};

it('orders the selected units on ground, enemies and resources', () => {
  for (const intent of ['move', 'attack', 'gather', 'revive'] as const) {
    expect(tapAction({ ...tap, intent })).toBe('command');
  }
});

it('selects own units, anything while adding, and with nothing selected', () => {
  expect(tapAction({ ...tap, ownUnit: true })).toBe('select');
  expect(tapAction({ ...tap, adding: true })).toBe('select');
  expect(tapAction({ ...tap, units: false })).toBe('select');
});

it('selects an own building unless there is work to do at it', () => {
  expect(tapAction({ ...tap, ownBuilding: true })).toBe('select');
  expect(tapAction({ ...tap, ownBuilding: true, intent: 'build' })).toBe('command');
  expect(tapAction({ ...tap, ownBuilding: true, intent: 'repair' })).toBe('command');
  expect(tapAction({ ...tap, ownBuilding: true, intent: 'attack' })).toBe('command');
});
