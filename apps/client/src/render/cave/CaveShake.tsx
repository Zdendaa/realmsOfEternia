import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3 } from 'three';
import { useGameStore } from '../../state/gameStore';
import { shakeAmount } from './omen';

/** Frequencies of the shake (radians per second), unrelated so it never looks periodic. */
const FREQ = { x: 37, y: 29, z: 43 } as const;

/**
 * Shakes the camera while the cave tremors, stirs or its dragon walks near. The offset is
 * added just before the scene is drawn (the fog pass renders at priority 1) and taken off
 * again right after, so the camera controls, picking and the rest never see it: it is only
 * in the picture. Per-frame values live in refs, never in React state.
 */
export function CaveShake() {
  const applied = useRef(new Vector3());

  useFrame(({ camera, clock }) => {
    const { state } = useGameStore.getState();
    const cave = state.cave;
    if (!cave) return;
    let distance: number | null = null;
    if (cave.dragon.mode === 'awake') {
      const dragon = state.units.find((u) => u.id === cave.dragonId);
      if (dragon) distance = Math.hypot(dragon.x - camera.position.x, dragon.z - camera.position.z);
    }
    const amount = shakeAmount(cave, distance);
    if (amount === 0) return;
    const t = clock.elapsedTime;
    applied.current.set(
      Math.sin(t * FREQ.x) * amount,
      Math.sin(t * FREQ.y + 1.3) * amount * 0.6,
      Math.sin(t * FREQ.z + 2.1) * amount,
    );
    camera.position.add(applied.current);
  }, 0.9);

  // After the scene is drawn: put the camera back where the controls left it.
  useFrame(({ camera }) => {
    if (applied.current.lengthSq() === 0) return;
    camera.position.sub(applied.current);
    camera.updateMatrixWorld();
    applied.current.set(0, 0, 0);
  }, 1.1);

  return null;
}
