import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { DRAG_THRESHOLD } from '../render/camera/cameraRotate';
import { rejectionCue } from '../audio/commandCues';
import { playSound } from '../audio/engine';
import { useGameStore } from '../state/gameStore';
import { isTouchEvent } from '../state/inputStore';
import { markPlacedSite, selectedBuilders } from './buildingOrders';
import { usePlacementStore } from '../state/placementStore';

/** A left press that moves less than this (px) is a click; more is a drag (camera or walls). */
const CLICK_TOLERANCE = DRAG_THRESHOLD;

/** Builds what the ghost shows; `keep` leaves the tool active. */
export function placeCandidate(keep: boolean): void {
  const placement = usePlacementStore.getState();
  if (!placement.candidate || !placement.feedback) return;
  if (!placement.feedback.ok) {
    playSound(rejectionCue(placement.feedback.issues));
    return;
  }
  // Selected serfs go straight to build it.
  const command = { ...placement.candidate, ...selectedBuilders() };
  const result = useGameStore.getState().dispatch(command);
  if (result.ok && command.builderIds) markPlacedSite(command);
  if (result.ok && !keep) placement.select(null);
}

/**
 * Placement controls on the canvas: left click builds (Shift keeps the tool active; the
 * selected serfs, if any, are sent to build it),
 * right click cancels, R rotates. A left drag (middle drag or Alt + left turns the camera)
 * is no click: a click is only recognized when the pointer barely moved. The right button
 * is for orders only, so a right click cancels however much it moved.
 */
export function usePlacementInput() {
  const element = useThree((s) => s.gl.domElement);

  useEffect(() => {
    let press: { x: number; y: number; button: number } | null = null;

    const onPointerDown = (event: PointerEvent) => {
      if (isTouchEvent(event)) return;
      if (event.button === 0 && event.altKey) return; // turns the camera
      press = { x: event.clientX, y: event.clientY, button: event.button };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (isTouchEvent(event)) return;
      const start = press;
      press = null;
      if (!start || start.button !== event.button) return;
      const placement = usePlacementStore.getState();
      if (!placement.selected) return;
      if (event.button === 2) {
        placement.select(null);
        return;
      }
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_TOLERANCE) return;
      if (event.button === 0) placeCandidate(event.shiftKey);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyR' || event.repeat || event.target instanceof HTMLInputElement) return;
      const placement = usePlacementStore.getState();
      if (placement.selected) placement.rotate();
    };

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [element]);
}
