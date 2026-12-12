import { isGate, isWall, type BuildingId } from '@roe/game-data';
import { toPlacedFootprint, type BuildingInstance } from '@roe/sim';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  MeshStandardMaterial,
  DoubleSide,
  type BufferGeometry,
  type InstancedMesh,
} from 'three';
import { useGameStore } from '../../state/gameStore';
import { ownerColor } from '../units/unitColors';
import {
  bannerCloth,
  bannerPole,
  boneRack,
  hideFrame,
  propMatrix,
  skullPole,
  stake,
  tuskArch,
  wallSpikes,
} from './orcGeometry';
import { ORC_LOOK_ON, orcLookFor } from './orcLook';

/** One placed prop. */
interface Spot {
  x: number;
  y: number;
  z: number;
  turn: number;
  scale: number;
  /** The owner's color, for banner cloth. */
  color?: Color;
}

type SetName =
  | 'stake'
  | 'skullPole'
  | 'tuskArch'
  | 'bannerPole'
  | 'bannerCloth'
  | 'boneRack'
  | 'hideFrame'
  | 'wallSpike';

const BUILDERS: Record<SetName, () => BufferGeometry> = {
  stake,
  skullPole,
  tuskArch: () => tuskArch(3.2),
  bannerPole,
  bannerCloth,
  boneRack,
  hideFrame,
  wallSpike: wallSpikes,
};
const SET_NAMES = Object.keys(BUILDERS) as SetName[];
const CAPACITY = 700;

/** Buildings that count as the faction's war camps (they train soldiers). */
const WARCAMPS: readonly BuildingId[] = ['barracks', 'archeryRange'];

/** The props of every orc-looking building and wall, by prop set. */
function placeProps(
  buildings: readonly BuildingInstance[],
  heightAt: (x: number, z: number) => number,
): Record<SetName, Spot[]> {
  const out = Object.fromEntries(SET_NAMES.map((n) => [n, [] as Spot[]])) as Record<
    SetName,
    Spot[]
  >;
  for (const b of buildings) {
    if (!orcLookFor(b.ownerId) || b.status !== 'complete') continue;
    if (isWall(b.type)) {
      const y = heightAt(b.x, b.z) + (b.type === 'stoneWall' || b.type === 'stoneGate' ? 2.6 : 1.9);
      if (isGate(b.type)) {
        out.tuskArch.push({
          x: b.x,
          y: heightAt(b.x, b.z),
          z: b.z,
          turn: b.rotation + Math.PI / 2,
          scale: 1,
        });
      } else {
        out.wallSpike.push({ x: b.x, y, z: b.z, turn: b.rotation, scale: 1 });
      }
      continue;
    }
    const area = toPlacedFootprint(b);
    const { w, d } = area.footprint;
    const cos = Math.cos(area.rotation);
    const sin = Math.sin(area.rotation);
    /** A point in the building's frame (+Z in front of its door), on the ground. */
    const at = (lx: number, lz: number) => {
      const x = b.x + lx * cos + lz * sin;
      const z = b.z - lx * sin + lz * cos;
      return { x, z, y: heightAt(x, z) };
    };
    const turn = area.rotation;
    const color = b.ownerId === null ? undefined : ownerColor(b.ownerId);
    const put = (set: SetName, lx: number, lz: number, extra = 0, scale = 1) => {
      const p = at(lx, lz);
      out[set].push({ ...p, turn: turn + extra, scale, ...(color ? { color } : {}) });
    };
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      put('stake', (sx * w) / 2, (sz * d) / 2, sx + sz);
    }
    if (b.type === 'townHall') {
      put('tuskArch', 0, d / 2 + 1.3, 0, 1.7);
      for (const side of [-1, 1]) {
        put('bannerPole', side * (w / 2 + 0.8), d / 2 + 0.6);
        put('bannerCloth', side * (w / 2 + 0.8), d / 2 + 0.6);
        put('skullPole', side * (w / 2 + 2.2), d / 2 + 2.8, side * 0.4);
      }
    } else if (WARCAMPS.includes(b.type)) {
      put('boneRack', -w / 4, d / 2 + 1.5);
      put('hideFrame', w / 4 + 0.8, d / 2 + 1.5, -0.25);
      put('bannerPole', -w / 2 - 0.6, d / 2 + 0.4);
      put('bannerCloth', -w / 2 - 0.6, d / 2 + 0.4);
    } else if (b.type === 'library' || b.type === 'siegeWorkshop') {
      put('hideFrame', w / 2 + 1, d / 2 + 0.6, -0.4);
    }
  }
  return out;
}

/** Writes `spots` into `mesh`'s instances (and their colors, when the spots have any). */
function fillInstances(mesh: InstancedMesh | null, spots: readonly Spot[], colored: boolean): void {
  if (!mesh) return;
  const count = Math.min(spots.length, CAPACITY);
  for (let i = 0; i < count; i++) {
    const s = spots[i] as Spot;
    mesh.setMatrixAt(i, propMatrix(s.x, s.y, s.z, s.turn, s.scale));
    if (colored) mesh.setColorAt(i, s.color ?? WHITE);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

const WHITE = new Color('#ffffff');

/**
 * C.8a, the look spike (`?orcLook=1`, development only): stakes at the corners of every other
 * player's buildings, a tusk arch, banners and skull poles at the Town Hall, bone racks and
 * hides at the war camps, a tusk arch over each gate and spikes along every wall segment, to
 * see whether tint and props together read as an orc village. Cosmetic and temporary.
 */
export function OrcProps() {
  const buildings = useGameStore((s) => s.state.buildings);
  const heights = useGameStore((s) => s.ctx.heights);
  const meshes = useRef<Partial<Record<SetName, InstancedMesh | null>>>({});
  const geometries = useMemo(
    () =>
      Object.fromEntries(SET_NAMES.map((n) => [n, BUILDERS[n]()])) as Record<
        SetName,
        BufferGeometry
      >,
    [],
  );
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        flatShading: true,
        side: DoubleSide,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geometries)) g.dispose();
      material.dispose();
    },
    [geometries, material],
  );
  const spots = useMemo(
    () => placeProps(buildings, (x, z) => heights.getHeightAt(x, z)),
    [buildings, heights],
  );

  useLayoutEffect(() => {
    for (const name of SET_NAMES) {
      fillInstances(meshes.current[name] ?? null, spots[name], name === 'bannerCloth');
    }
  }, [spots]);

  if (!ORC_LOOK_ON) return null;
  return (
    <>
      {SET_NAMES.map((name) => (
        <instancedMesh
          key={name}
          ref={(mesh) => {
            meshes.current[name] = mesh;
          }}
          args={[geometries[name], material, CAPACITY]}
          castShadow
          frustumCulled={false}
        />
      ))}
    </>
  );
}
