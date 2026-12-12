import { createRng, caveZoneAt } from '@roe/shared';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  Vector3,
  type InstancedMesh,
} from 'three';
import { useGameStore } from '../../state/gameStore';

/** Crystals on the cave floor, all from one seed (cosmetic: no collision, no gameplay). */
const COUNT = 46;
const SEED = 0xc47a;
const COLORS = ['#7a5cff', '#4ad0e8', '#b05cff', '#4a8cff'] as const;

/**
 * Glowing crystals standing around the cave floor's rim, where the cliffs meet it: the
 * cave's own light. One instanced mesh with an emissive material. Placed from a fixed
 * seed, so every player sees the same cave; rejected spots (a ramp's mouth, the floor's
 * middle where players build) are skipped, and nothing here touches the simulation.
 */
export function CaveCrystals() {
  const world = useGameStore((s) => s.world);
  const heights = world.heights;
  const cave = world.cave;
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => new OctahedronGeometry(1, 0).scale(0.45, 1, 0.45), []);
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#8a7cff',
        emissiveIntensity: 1.6,
        roughness: 0.35,
        flatShading: true,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  const spots = useMemo(() => {
    if (!cave) return [];
    const rng = createRng(world.map.seed ^ SEED);
    const found: { x: number; y: number; z: number; scale: number; turn: number; color: string }[] =
      [];
    for (let tries = 0; found.length < COUNT && tries < COUNT * 40; tries++) {
      const angle = rng() * Math.PI * 2;
      const radius = cave.radius - 1.5 - rng() * 3;
      const x = cave.x + Math.cos(angle) * radius;
      const z = cave.z + Math.sin(angle) * radius;
      if (caveZoneAt(cave, x, z) !== 'floor') continue;
      // Leave each ramp's mouth open: nothing within a ramp's width of its line.
      const nearWay = cave.ways.some((way) => {
        const along = (x - cave.x) * way.ux + (z - cave.z) * way.uz;
        const across = Math.abs((x - cave.x) * way.nx + (z - cave.z) * way.nz);
        return along > 0 && across < way.width / 2 + 2;
      });
      const scale = 0.7 + rng() * 1.1;
      const turn = rng() * Math.PI;
      const color = COLORS[Math.floor(rng() * COLORS.length)] as string;
      if (nearWay) continue;
      found.push({ x, y: heights.getHeightAt(x, z), z, scale, turn, color });
    }
    return found;
  }, [cave, heights, world.map.seed]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    const rotation = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const color = new Color();
    spots.forEach((spot, i) => {
      rotation.setFromAxisAngle(up, spot.turn);
      matrix.compose(
        new Vector3(spot.x, spot.y + spot.scale * 0.8, spot.z),
        rotation,
        new Vector3(spot.scale, spot.scale * 1.8, spot.scale),
      );
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(spot.color));
    });
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [spots]);

  if (!cave || spots.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, COUNT]} frustumCulled={false} />;
}
