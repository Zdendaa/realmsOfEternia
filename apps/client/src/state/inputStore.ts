import { create } from 'zustand';

/** Whether the device's main pointer is a finger (a phone or tablet). */
export const isTouchDevice = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);

/** UI-only state of touch input. */
interface InputState {
  /** The last press was a finger or a pen: show the touch controls. */
  touch: boolean;
  /** The next one-finger drag draws a selection box. */
  boxArmed: boolean;
  /** Taps and boxes add to the selection (touch's Shift). */
  adding: boolean;
  /** The building tool stays after placing. */
  keepPlacing: boolean;
  /** Compact HUD: the selection panel shows only its head, for units and for a building. */
  unitsFolded: boolean;
  buildingFolded: boolean;
  /** Where a finger is aiming an ability (client px), or null. */
  aimAt: { x: number; y: number } | null;
  set: (patch: Partial<Omit<InputState, 'set'>>) => void;
}

export const useInputStore = create<InputState>()((set) => ({
  touch: isTouchDevice(),
  boxArmed: false,
  adding: false,
  keepPlacing: false,
  unitsFolded: true,
  buildingFolded: false,
  aimAt: null,
  set: (patch) => set(patch),
}));

/** Follows which kind of pointer is in use (a touch laptop has both). Returns how to stop. */
export function trackPointerType(): () => void {
  const onDown = (event: PointerEvent) => {
    const touch = event.pointerType !== 'mouse';
    if (touch !== useInputStore.getState().touch) useInputStore.setState({ touch });
  };
  window.addEventListener('pointerdown', onDown, true);
  return () => window.removeEventListener('pointerdown', onDown, true);
}

/** Touch has its own handler (`useTouchInput`): mouse handlers skip it. */
export const isTouchEvent = (event: { pointerType: string }) => event.pointerType !== 'mouse';
