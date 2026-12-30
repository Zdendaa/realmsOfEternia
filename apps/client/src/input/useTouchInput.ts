import { useThree } from '@react-three/fiber';
import { BUILDINGS, isWall } from '@roe/game-data';
import { useEffect } from 'react';
import { cameraRig } from '../render/camera/cameraRig';
import { groundAt, snapStart } from '../render/placement/wallLine';
import { useCommandModeStore } from '../state/commandModeStore';
import { LOCAL_PLAYER } from '../state/gameStore';
import { isTouchEvent, useInputStore } from '../state/inputStore';
import { usePlacementStore } from '../state/placementStore';
import { useSelectionStore } from '../state/selectionStore';
import { dragBox } from '../ui/dragBox';
import { castAimed } from './abilityAim';
import { commandIntent } from './cursorKind';
import { rallyAtPointer } from './rally';
import { pickPointerTarget } from './pointerTarget';
import {
  attackMoveSelected,
  boxSelect,
  clickSelect,
  commandSelected,
  selectKind,
} from './selectionActions';
import { selectionKinds } from './selectionKinds';
import { createGestures, LONG_PRESS_MS, type Gesture } from './touch/gestures';
import { tapAction } from './touch/tapAction';

/** How much wider a finger picks units than a mouse does. */
const TOUCH_REACH = 1.6;
/** A drag starting this close (world units) outside the ghost's footprint still moves it. */
const GHOST_GRAB = 1.5;

/** What the one-finger gesture in progress is for. */
type Drag =
  | { kind: 'pan' }
  | { kind: 'aim' }
  | { kind: 'box'; x: number; y: number }
  /** The ghost keeps its offset from the finger, so it doesn't jump under it. */
  | { kind: 'ghost'; dx: number; dz: number }
  | { kind: 'wall' };

/**
 * Touch controls on the canvas (the mouse has its own handlers, which skip touch):
 * one finger pans, taps select or order, a long press (or the Box button) starts a box,
 * two fingers zoom and turn. While building, a finger moves the ghost or draws the wall;
 * while aiming, it moves the ring and casts on lifting.
 */
export function useTouchInput() {
  const element = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const gestures = createGestures();
    let drag: Drag | null = null;
    let timer = 0;

    const ground = (x: number, y: number) => groundAt(element, camera, x, y);
    const aiming = () => useCommandModeStore.getState().mode === 'ability';
    const placing = () => usePlacementStore.getState().selected;

    const aimAt = (x: number, y: number) => useInputStore.setState({ aimAt: { x, y } });
    /** Lifting the finger casts, unless it lifts on the Cancel button. */
    const cast = (x: number, y: number) => {
      useInputStore.setState({ aimAt: null });
      if (!aiming()) return;
      if (document.elementFromPoint(x, y)?.closest('[data-touch-cancel]')) {
        useCommandModeStore.getState().setMode(null);
      } else castAimed(pickPointerTarget(element, camera, x, y, TOUCH_REACH));
    };

    const tap = (x: number, y: number, double: boolean) => {
      const placement = usePlacementStore.getState();
      if (placement.selected) {
        const point = isWall(placement.selected) ? null : ground(x, y);
        if (point) placement.setAnchor(point);
        return;
      }
      const { units } = useSelectionStore.getState();
      const kinds = selectionKinds(units);
      const modes = useCommandModeStore.getState();
      if (modes.mode === 'rally') {
        rallyAtPointer(element, camera, x, y, TOUCH_REACH);
        modes.setMode(null);
        return;
      }
      if (modes.mode === 'attackMove') {
        if (kinds.fighters) {
          attackMoveSelected(element, camera, x, y, false, TOUCH_REACH);
          return;
        }
        modes.setMode(null);
      }
      const target = pickPointerTarget(element, camera, x, y, TOUCH_REACH);
      const { adding } = useInputStore.getState();
      if (double && !adding && target.unitId !== null) {
        selectKind(element, camera, target.unitId);
        return;
      }
      const action = tapAction({
        ownUnit: target.unitId !== null,
        ownBuilding: target.building?.ownerId === LOCAL_PLAYER,
        units: units.length > 0,
        adding,
        intent: commandIntent(target, kinds).kind,
      });
      if (action === 'select') clickSelect(element, camera, x, y, adding, TOUCH_REACH);
      else commandSelected(element, camera, x, y, TOUCH_REACH);
    };

    /** What a drag from (x, y) is for. */
    const dragKind = (x: number, y: number, held: boolean): Drag => {
      if (aiming()) return { kind: 'aim' };
      const { selected, anchor } = usePlacementStore.getState();
      if (selected && isWall(selected)) return { kind: 'wall' };
      if (selected) {
        const point = ground(x, y);
        if (point && anchor) {
          const { w, d } = BUILDINGS[selected].footprint;
          const reach = Math.max(w, d) / 2 + GHOST_GRAB;
          const dx = anchor.x - point.x;
          const dz = anchor.z - point.z;
          if (Math.abs(dx) <= reach && Math.abs(dz) <= reach) return { kind: 'ghost', dx, dz };
        }
        return { kind: 'pan' };
      }
      return held || useInputStore.getState().boxArmed ? { kind: 'box', x, y } : { kind: 'pan' };
    };

    const move = (fromX: number, fromY: number, x: number, y: number) => {
      if (!drag) return;
      if (drag.kind === 'pan') cameraRig.current?.drag(fromX, fromY, x, y);
      else if (drag.kind === 'aim') aimAt(x, y);
      else if (drag.kind === 'box') dragBox.show(drag.x, drag.y, x, y);
      else {
        const point = ground(x, y);
        const placement = usePlacementStore.getState();
        if (!point) return;
        if (drag.kind === 'ghost') {
          placement.setAnchor({ x: point.x + drag.dx, z: point.z + drag.dz });
        } else if (placement.line) placement.setLine({ from: placement.line.from, to: point });
      }
    };

    const handle = (gesture: Gesture) => {
      switch (gesture.type) {
        case 'press':
          drag = null;
          if (aiming()) aimAt(gesture.x, gesture.y);
          break;
        case 'hold':
          if (!aiming() && !placing()) {
            dragBox.ring(gesture.x, gesture.y);
            // Not on iOS; the ring is the sign there.
            navigator.vibrate?.(15);
          }
          break;
        case 'tap':
          if (aiming()) cast(gesture.x, gesture.y);
          else tap(gesture.x, gesture.y, gesture.double);
          break;
        case 'dragStart': {
          const { x0, y0, x, y, held } = gesture;
          dragBox.ring(null);
          drag = dragKind(x0, y0, held);
          if (drag.kind === 'wall') {
            const from = ground(x0, y0);
            if (from) {
              const placement = usePlacementStore.getState();
              placement.setWallWarning(null);
              const start = snapStart(from);
              placement.setLine({ from: start, to: start });
            }
          }
          move(x0, y0, x, y);
          break;
        }
        case 'drag':
          move(gesture.fromX, gesture.fromY, gesture.x, gesture.y);
          break;
        case 'dragEnd':
          if (drag?.kind === 'aim') cast(gesture.x, gesture.y);
          else if (drag?.kind === 'box') {
            const { adding } = useInputStore.getState();
            dragBox.hide();
            boxSelect(element, camera, drag, gesture.x, gesture.y, adding);
            useInputStore.setState({ boxArmed: false });
          }
          drag = null;
          break;
        case 'release':
          dragBox.ring(null);
          if (aiming()) cast(gesture.x, gesture.y);
          break;
        case 'pinch':
          cameraRig.current?.drag(gesture.fromX, gesture.fromY, gesture.x, gesture.y);
          cameraRig.current?.pinch(gesture.scale, gesture.angle);
          break;
        case 'cancel':
          dragBox.hide();
          dragBox.ring(null);
          useInputStore.setState({ aimAt: null });
          // A second finger during a wall's drawing calls the line off.
          if (drag?.kind === 'wall') usePlacementStore.getState().setLine(null);
          drag = null;
          break;
      }
    };
    const run = (list: Gesture[]) => list.forEach(handle);

    const point = (event: PointerEvent) => ({
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
    });
    const onDown = (event: PointerEvent) => {
      if (!isTouchEvent(event)) return;
      window.clearTimeout(timer);
      const id = event.pointerId;
      timer = window.setTimeout(() => run(gestures.longPress(id)), LONG_PRESS_MS);
      run(gestures.down(point(event), event.isPrimary));
    };
    const onMove = (event: PointerEvent) => {
      if (isTouchEvent(event)) run(gestures.move(point(event)));
    };
    const onUp = (event: PointerEvent) => {
      if (!isTouchEvent(event)) return;
      window.clearTimeout(timer);
      run(gestures.up(point(event)));
    };
    const onCancel = () => {
      window.clearTimeout(timer);
      run(gestures.cancel());
    };
    const onPointerCancel = (event: PointerEvent) => {
      if (isTouchEvent(event)) onCancel();
    };

    element.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onPointerCancel);
    document.addEventListener('visibilitychange', onCancel);
    return () => {
      element.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      document.removeEventListener('visibilitychange', onCancel);
      onCancel();
    };
  }, [element, camera]);
}
