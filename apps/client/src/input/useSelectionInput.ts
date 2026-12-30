import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { DRAG_THRESHOLD } from '../render/camera/cameraRotate';
import { useCommandModeStore } from '../state/commandModeStore';
import { isTouchEvent } from '../state/inputStore';
import { usePlacementStore } from '../state/placementStore';
import { useSelectionStore } from '../state/selectionStore';
import { dragBox } from '../ui/dragBox';
import { castAimed, pressAbilityKey } from './abilityAim';
import { requestDemolish } from './buildingOrders';
import { createDoubleClick } from './doubleClick';
import { rallyAtPointer, rallyBuilding, startRally } from './rally';
import { pickPointerTarget } from './pointerTarget';
import {
  attackMoveSelected,
  boxSelect,
  clickSelect,
  commandSelected,
  selectKind,
  startAttackMove,
  stopSelected,
} from './selectionActions';
import { selectionKinds } from './selectionKinds';
import { selectNextIdleWorker } from '../ui/guidance/idleWorkers';

/** Keys typed into a form field are not commands. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

/** A left press that moves less than this (px) is a click; more starts a box selection. */
const CLICK_TOLERANCE = DRAG_THRESHOLD;

interface Press {
  x: number;
  y: number;
  /** The construction tool was active when the press started: placement input owns it. */
  placing: boolean;
  /** The left press has moved far enough to become a box selection. */
  boxing: boolean;
}

/**
 * Selection and unit commands on the canvas:
 * - left click selects a unit or a building (Shift toggles units), left drag box-selects,
 *   a double click selects every unit of that kind on screen,
 * - right click sends the selected units (the right button never moves the camera),
 *   Esc clears the selection, Delete cancels or demolishes the selected own building.
 * Presses that start while the construction tool is active belong to the placement input.
 */
export function useSelectionInput() {
  const element = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    let left: Press | null = null;
    let right: Press | null = null;
    const clicks = createDoubleClick();
    // Another selection ends a waiting rally point: it belonged to that building.
    const unsubscribe = useSelectionStore.subscribe(() => {
      const modes = useCommandModeStore.getState();
      if (modes.mode === 'rally' && !rallyBuilding()) modes.setMode(null);
    });

    const onPointerDown = (event: PointerEvent) => {
      if (isTouchEvent(event)) return;
      const placing = usePlacementStore.getState().selected !== null;
      const press = { x: event.clientX, y: event.clientY, placing, boxing: false };
      // Alt + left drag turns the camera (see `startsRotation`): not a selection.
      if (event.button === 0 && !event.altKey) left = press;
      if (event.button === 2) right = press;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (isTouchEvent(event)) return;
      if (!left || left.placing || useCommandModeStore.getState().mode === 'ability') return;
      const moved = Math.hypot(event.clientX - left.x, event.clientY - left.y);
      if (!left.boxing && moved > CLICK_TOLERANCE) left.boxing = true;
      if (left.boxing) dragBox.show(left.x, left.y, event.clientX, event.clientY);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (isTouchEvent(event)) return;
      if (event.button === 0 && left) {
        const press = left;
        left = null;
        dragBox.hide();
        if (press.placing) return;
        if (useCommandModeStore.getState().mode === 'ability') {
          const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
          if (moved <= CLICK_TOLERANCE) {
            castAimed(pickPointerTarget(element, camera, event.clientX, event.clientY));
          }
          return;
        }
        if (useCommandModeStore.getState().mode === 'rally' && !press.boxing) {
          rallyAtPointer(element, camera, event.clientX, event.clientY);
          useCommandModeStore.getState().setMode(null);
          return;
        }
        // Attack-move ends when no selected unit can fight any more.
        if (useCommandModeStore.getState().mode === 'attackMove' && !selectionKinds().fighters)
          useCommandModeStore.getState().setMode(null);
        if (useCommandModeStore.getState().mode === 'attackMove' && !press.boxing) {
          attackMoveSelected(element, camera, event.clientX, event.clientY, event.shiftKey);
          return;
        }
        if (press.boxing) {
          clicks.reset();
          boxSelect(element, camera, press, event.clientX, event.clientY, event.shiftKey);
          return;
        }
        const { unitId } = pickPointerTarget(element, camera, event.clientX, event.clientY);
        const double = clicks.click({
          x: event.clientX,
          y: event.clientY,
          time: event.timeStamp,
          unitId,
          modified: event.shiftKey || event.ctrlKey || event.metaKey,
        });
        if (double && unitId !== null) selectKind(element, camera, unitId);
        else clickSelect(element, camera, event.clientX, event.clientY, event.shiftKey);
      }
      if (event.button === 2 && right) {
        const press = right;
        right = null;
        // The right button only gives orders: a hand that slips while clicking still orders.
        if (!press.placing) {
          // A right click cancels a waiting attack-move instead of commanding.
          if (useCommandModeStore.getState().mode) useCommandModeStore.getState().setMode(null);
          else if (rallyBuilding()) rallyAtPointer(element, camera, event.clientX, event.clientY);
          else commandSelected(element, camera, event.clientX, event.clientY);
        }
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target) || usePlacementStore.getState().selected) return;
      // Esc is `input/escape.ts`.
      if ((event.code === 'Delete' || event.code === 'Backspace') && !event.repeat) {
        // Delete (Backspace on a Mac keyboard): cancel or demolish the selected building.
        requestDemolish(useSelectionStore.getState().building);
      } else if (event.code === 'KeyT' && !event.repeat) startRally();
      else if (event.code === 'KeyF' && !event.repeat) startAttackMove();
      else if (!event.repeat && pressAbilityKey(event.code)) return;
      else if (event.code === 'KeyX' && !event.repeat) stopSelected();
      else if (event.code === 'Period' && !event.repeat) selectNextIdleWorker();
    };

    // Presses start on the canvas; moves and releases are tracked on the window, so a box
    // dragged over the HUD or outside the canvas still finishes.
    element.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      dragBox.hide();
      unsubscribe();
    };
  }, [element, camera]);
}
