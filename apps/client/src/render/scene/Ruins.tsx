import { useGLTF } from '@react-three/drei';
import { HEXAGON_PACK, isWall } from '@roe/game-data';
import { distanceToFootprint, SIMULATION_TICK_RATE, type HeightField } from '@roe/shared';
import { footprintOf, toPlacedFootprint, type BuildingInstance, type Ruin } from '@roe/sim';
import { useMemo } from 'react';
import { useGameStore } from '../../state/gameStore';
import { drawsEffects, useSettingsStore } from '../../state/settingsStore';
import { shownAt } from '../fog/knowledge';
import { publicUrl } from './settlement/modelAssets';
import { ModelInstances, type ModelInstance } from './settlement/ModelInstances';
import { SmokePuffs, type SmokeEmitter, type SmokeStyle } from './SmokePuffs';

useGLTF.preload(publicUrl(HEXAGON_PACK.ruin.model), false);

/** Share of the footprint the rubble covers. */
const RUIN_FILL = 0.9;
/** Seconds a ruin smokes after the building fell. */
const SMOKE_SECONDS = 45;
/** Height of the smoke source above the ground. */
const SMOKE_HEIGHT = 1.2;

/** Seconds the dust of the collapse billows out after a building fell. */
const COLLAPSE_SECONDS = 1.5;
/** Where the dust comes out, as shares of the footprint: the middle and four corners. */
const COLLAPSE_SPOTS = [
  [0, 0],
  [0.3, 0.3],
  [-0.3, 0.3],
  [0.3, -0.3],
  [-0.3, -0.3],
] as const;

/** A short, thick burst of dust and smoke as the building comes down. */
const COLLAPSE_DUST: SmokeStyle = {
  color: '#8c7f6c',
  opacity: 0.45,
  maxPuffs: 200,
  emitEvery: 0.06,
  lifetime: 1.8,
  rise: 3.2,
  drift: 2.4,
  startSize: 0.6,
  endSize: 1.9,
};

/** Dark, heavy smoke from burning rubble. */
const RUIN_SMOKE: SmokeStyle = {
  color: '#4a4541',
  opacity: 0.4,
  maxPuffs: 160,
  emitEvery: 0.35,
  lifetime: 4.5,
  rise: 7,
  drift: 1.8,
  startSize: 0.3,
  endSize: 1.0,
};

/**
 * Fits the rubble to `RUIN_FILL` of the footprint with one scale; a wall's rubble is
 * stretched along its long, thin footprint instead.
 */
function ruinFit(ruin: Ruin): Pick<ModelInstance, 'scale' | 'stretch'> {
  const { w, d } = footprintOf(ruin.type, ruin.rotation);
  const { size } = HEXAGON_PACK.ruin;
  const x = (w * RUIN_FILL) / size.w;
  const z = (d * RUIN_FILL) / size.d;
  return isWall(ruin.type) ? { scale: 1, stretch: { x, y: z, z } } : { scale: Math.min(x, z) };
}

/**
 * Where buildings were destroyed (`GameState.ruins`): the Hexagon pack's rubble, sized to
 * the footprint, a burst of dust as it comes down, and dark smoke for the first minute or
 * so (both off with the "Fire and smoke" setting). A ruin under a building built
 * on the spot later is hidden. Cosmetic only: ruins block nothing.
 */
export function Ruins({
  ruins,
  buildings,
  heights,
}: {
  ruins: readonly Ruin[];
  buildings: readonly BuildingInstance[];
  heights: HeightField;
}) {
  const visible = useMemo(() => {
    const footprints = buildings.map(toPlacedFootprint);
    return ruins.filter((r) => !footprints.some((f) => distanceToFootprint(f, r.x, r.z) === 0));
  }, [ruins, buildings]);
  const instances = useMemo(
    () =>
      visible.map((r): ModelInstance => ({
        x: r.x,
        y: heights.getHeightAt(r.x, r.z),
        z: r.z,
        rotation: r.rotation,
        ...ruinFit(r),
      })),
    [visible, heights],
  );
  const sources = useMemo(
    () =>
      // A breached wall would be a line of fires: only buildings smoke.
      visible
        .filter((r) => !isWall(r.type))
        .map((r): SmokeEmitter & { destroyedAt: number } => ({
          id: r.id,
          x: r.x,
          y: heights.getHeightAt(r.x, r.z) + SMOKE_HEIGHT,
          z: r.z,
          destroyedAt: r.destroyedAt,
        })),
    [visible, heights],
  );
  const emitters = () => {
    const tick = useGameStore.getState().state.tick;
    const limit = SMOKE_SECONDS * SIMULATION_TICK_RATE;
    return sources.filter((s) => tick - s.destroyedAt < limit);
  };
  // The collapse, where the player sees it happen (not in the fog).
  const collapses = useMemo(
    () =>
      visible.flatMap((r) => {
        const { w, d } = footprintOf(r.type, r.rotation);
        const y = heights.getHeightAt(r.x, r.z) + 0.5;
        const spots = isWall(r.type) ? COLLAPSE_SPOTS.slice(0, 1) : COLLAPSE_SPOTS;
        return spots.map(([sx, sz], k) => ({
          id: r.id * 8 + k,
          x: r.x + sx * w,
          y,
          z: r.z + sz * d,
          ruin: r,
        }));
      }),
    [visible, heights],
  );
  const dust = () => {
    const tick = useGameStore.getState().state.tick;
    const limit = COLLAPSE_SECONDS * SIMULATION_TICK_RATE;
    return collapses.filter(
      (c) => tick - c.ruin.destroyedAt < limit && shownAt(c.ruin.ownerId, c.x, c.z),
    );
  };
  const effects = useSettingsStore(drawsEffects);

  return (
    <>
      {instances.length > 0 && (
        <ModelInstances modelPath={HEXAGON_PACK.ruin.model} instances={instances} />
      )}
      {effects && <SmokePuffs emitters={emitters} style={RUIN_SMOKE} />}
      {effects && <SmokePuffs emitters={dust} style={COLLAPSE_DUST} />}
    </>
  );
}
