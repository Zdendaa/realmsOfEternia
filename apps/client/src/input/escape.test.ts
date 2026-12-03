import { expect, it } from 'vitest';
import { useCommandModeStore } from '../state/commandModeStore';
import { useMenuStore } from '../state/menuStore';
import { usePlacementStore } from '../state/placementStore';
import { useSelectionStore } from '../state/selectionStore';
import { pressEscape } from './escape';

const now = () => ({
  mode: useCommandModeStore.getState().mode,
  placing: usePlacementStore.getState().selected,
  asked: useSelectionStore.getState().demolishAsked,
  building: useSelectionStore.getState().building,
  page: useMenuStore.getState().page,
});

it('does one thing per press, from the innermost out to the menu', () => {
  useSelectionStore.getState().selectBuilding(7);
  useSelectionStore.getState().askDemolish(7);
  usePlacementStore.getState().select('house');
  useCommandModeStore.getState().setMode('attackMove');

  const all = { mode: 'attackMove', placing: 'house', asked: 7, building: 7, page: null };
  expect(now()).toEqual(all);
  pressEscape();
  expect(now()).toEqual({ ...all, mode: null });
  pressEscape();
  expect(now()).toEqual({ ...all, mode: null, placing: null });
  pressEscape();
  expect(now()).toEqual({ ...all, mode: null, placing: null, asked: null });
  pressEscape();
  const clear = { mode: null, placing: null, asked: null, building: null, page: null };
  expect(now()).toEqual(clear);
  pressEscape();
  expect(now()).toEqual({ ...clear, page: 'main' });
});

it('goes back from a menu page to the menu, then to the game', () => {
  useMenuStore.getState().show('settings');
  pressEscape();
  expect(now().page).toBe('main');
  pressEscape();
  expect(now().page).toBeNull();
});
