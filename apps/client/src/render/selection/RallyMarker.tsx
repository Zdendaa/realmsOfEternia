import { entrancePoint } from '@roe/shared';
import { toPlacedFootprint, type BuildingInstance } from '@roe/sim';
import { useEffect, useMemo } from 'react';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, MeshBasicMaterial } from 'three';
import { useGameStore } from '../../state/gameStore';

const COLOR = '#ffe08a';
const POLE_HEIGHT = 3;
const DASH = 0.6;
const GAP = 0.45;
const WIDTH = 0.18;
/** How far the line floats over the ground. */
const LIFT = 0.12;

/** A dashed ribbon on the ground from `from` to `to`, following the terrain. */
function dashes(
  from: { x: number; z: number },
  to: { x: number; z: number },
  height: (x: number, z: number) => number,
): BufferGeometry {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz) || 1;
  const sideX = (-dz / length) * (WIDTH / 2);
  const sideZ = (dx / length) * (WIDTH / 2);
  const positions: number[] = [];
  const corner = (t: number, side: number) => {
    const x = from.x + (dx * t) / length + sideX * side;
    const z = from.z + (dz * t) / length + sideZ * side;
    positions.push(x, height(x, z) + LIFT, z);
  };
  for (let start = 0; start < length; start += DASH + GAP) {
    const end = Math.min(length, start + DASH);
    corner(start, 1);
    corner(end, 1);
    corner(start, -1);
    corner(end, 1);
    corner(end, -1);
    corner(start, -1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}

/** The pennant at the top of the pole, pointing along +X. */
function pennant(): BufferGeometry {
  const geometry = new BufferGeometry();
  const top = POLE_HEIGHT;
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, top, 0, 1.4, top - 0.4, 0, 0, top - 0.85, 0], 3),
  );
  return geometry;
}

/** A flag at the selected building's rally point, with a line from its entrance. */
export function RallyMarker({ building }: { building: BuildingInstance }) {
  const rally = useGameStore((s) => s.state.rallies?.[building.id]);
  const heights = useGameStore((s) => s.heights);
  const material = useMemo(() => new MeshBasicMaterial({ color: COLOR, side: DoubleSide }), []);
  const flag = useMemo(() => pennant(), []);
  const line = useMemo(() => {
    if (!rally) return null;
    const door = entrancePoint(toPlacedFootprint(building), 0);
    return dashes(door, rally, (x, z) => heights.getHeightAt(x, z));
  }, [rally, heights, building]);

  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => flag.dispose(), [flag]);
  useEffect(() => () => line?.dispose(), [line]);

  if (!rally || !line) return null;
  return (
    <>
      <mesh geometry={line} material={material} renderOrder={2} />
      <group position={[rally.x, heights.getHeightAt(rally.x, rally.z), rally.z]}>
        <mesh material={material} position={[0, POLE_HEIGHT / 2, 0]}>
          <cylinderGeometry args={[0.09, 0.09, POLE_HEIGHT, 6]} />
        </mesh>
        <mesh geometry={flag} material={material} />
      </group>
    </>
  );
}
