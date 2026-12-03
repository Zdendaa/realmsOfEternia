import { useCommandModeStore } from '../state/commandModeStore';
import { useMenuStore } from '../state/menuStore';
import { usePlacementStore } from '../state/placementStore';
import { useSelectionStore } from '../state/selectionStore';

/**
 * What one press of Esc does: the first of these that applies, and nothing else. The
 * only place that decides it, so two things never react to the same press.
 */
export function pressEscape(): void {
  const menu = useMenuStore.getState();
  const modes = useCommandModeStore.getState();
  const placement = usePlacementStore.getState();
  const selection = useSelectionStore.getState();
  if (menu.page !== null) menu.back();
  else if (modes.mode) modes.setMode(null);
  else if (placement.selected) placement.select(null);
  else if (selection.demolishAsked !== null) selection.askDemolish(null);
  else if (selection.units.length > 0 || selection.building !== null) selection.clear();
  else menu.show('main');
}

/** Listens for Esc while a match runs. Returns how to stop. */
export function listenForEscape(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== 'Escape' || event.repeat) return;
    // An open dialog (the credits) takes it.
    if (document.querySelector('dialog[open]')) return;
    pressEscape();
  };
  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
