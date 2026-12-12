import { toPlacedFootprint } from '@roe/sim';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  CylinderGeometry,
  ConeGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type InstancedMesh,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGameStore } from '../../state/gameStore';
import { paint, prepare } from '../units/baked/propGeometry';
import { ORC_LOOK_ON, orcLookFor } from './orcLook';

/** A stake: a dark post with a sharpened top and an iron band. */
function stakeGeometry() {
  const post = paint(new CylinderGeometry(0.1, 0.14, 1.7, 6), '#4a3626');
  post.translate(0, 0.85, 0);
  const tip = paint(new ConeGeometry(0.14, 0.45, 6), '#3a2a1e');
  tip.translate(0, 1.92, 0);
  const band = paint(new CylinderGeometry(0.16, 0.16, 0.12, 6), '#6b6258');
  band.translate(0, 1.2, 0);
  return mergeGeometries([prepare(post), prepare(tip), prepare(band)]);
}

/** A skull on a pole: a tall pole, a pale skull, two dark eye sockets, horns. */
function skullPoleGeometry() {
  const pole = paint(new CylinderGeometry(0.08, 0.11, 3.2, 6), '#4a3626');
  pole.translate(0, 1.6, 0);
  const skull = paint(new SphereGeometry(0.34, 8, 6), '#d8cdb6');
  skull.translate(0, 3.3, 0);
  const eyeA = paint(new SphereGeometry(0.09, 5, 4), '#1d1710');
  eyeA.translate(-0.12, 3.35, 0.27);
  const eyeB = paint(new SphereGeometry(0.09, 5, 4), '#1d1710');
  eyeB.translate(0.12, 3.35, 0.27);
  const hornA = paint(new ConeGeometry(0.1, 0.5, 5), '#cfc2a4');
  hornA.rotateZ(0.9).translate(-0.4, 3.55, 0);
  const hornB = paint(new ConeGeometry(0.1, 0.5, 5), '#cfc2a4');
  hornB.rotateZ(-0.9).translate(0.4, 3.55, 0);
  return mergeGeometries([pole, skull, eyeA, eyeB, hornA, hornB].map((g) => prepare(g)));
}

const matrix = new Matrix4();
const rotation = new Quaternion();
const up = new Vector3(0, 1, 0);

/** Writes `list` into `mesh`'s instances, standing on the ground. */
function fillInstances(
  mesh: InstancedMesh | null,
  list: readonly { x: number; z: number; turn: number }[],
  heights: { getHeightAt(x: number, z: number): number },
): void {
  if (!mesh) return;
  list.forEach((s, i) => {
    rotation.setFromAxisAngle(up, s.turn);
    matrix.compose(
      new Vector3(s.x, heights.getHeightAt(s.x, s.z), s.z),
      rotation,
      new Vector3(1, 1, 1),
    );
    mesh.setMatrixAt(i, matrix);
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
}

/**
 * C.8a, the look spike (`?orcLook=1`, development only): spiked stakes at the corners of
 * every other player's buildings and a skull pole in front of each hall, to see whether
 * tint and props together read as an orc village. Cosmetic and temporary.
 */
export function OrcProps() {
  const buildings = useGameStore((s) => s.state.buildings);
  const heights = useGameStore((s) => s.ctx.heights);
  const stakes = useRef<InstancedMesh>(null);
  const poles = useRef<InstancedMesh>(null);
  const stakeGeo = useMemo(() => stakeGeometry(), []);
  const poleGeo = useMemo(() => skullPoleGeometry(), []);
  const material = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
    [],
  );
  useEffect(
    () => () => {
      stakeGeo.dispose();
      poleGeo.dispose();
      material.dispose();
    },
    [stakeGeo, poleGeo, material],
  );

  const spots = useMemo(() => {
    const stake: { x: number; z: number; turn: number }[] = [];
    const pole: { x: number; z: number; turn: number }[] = [];
    for (const b of buildings) {
      if (!orcLookFor(b.ownerId) || b.status !== 'complete') continue;
      const area = toPlacedFootprint(b);
      const { w, d } = area.footprint;
      const cos = Math.cos(area.rotation);
      const sin = Math.sin(area.rotation);
      const at = (x: number, z: number) => ({
        x: b.x + x * cos + z * sin,
        z: b.z - x * sin + z * cos,
      });
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const p = at((sx * w) / 2, (sz * d) / 2);
        stake.push({ ...p, turn: sx + sz });
      }
      if (b.type === 'townHall') {
        const p = at(w / 2 + 1.2, d / 2 + 1.6);
        pole.push({ ...p, turn: 0.4 });
        const q = at(-w / 2 - 1.2, d / 2 + 1.6);
        pole.push({ ...q, turn: -0.4 });
      }
    }
    return { stake, pole };
  }, [buildings]);

  useLayoutEffect(() => {
    fillInstances(stakes.current, spots.stake, heights);
    fillInstances(poles.current, spots.pole, heights);
  }, [spots, heights]);

  if (!ORC_LOOK_ON) return null;
  return (
    <>
      <instancedMesh
        ref={stakes}
        args={[stakeGeo, material, 600]}
        castShadow
        frustumCulled={false}
      />
      <instancedMesh ref={poles} args={[poleGeo, material, 40]} castShadow frustumCulled={false} />
    </>
  );
}
