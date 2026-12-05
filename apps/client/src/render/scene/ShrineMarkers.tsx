import { useFrame } from '@react-three/fiber';
import { SHRINE_RULES } from '@roe/game-data';
import type { HeightField } from '@roe/shared';
import { CAPTURE_TICKS, type BuildingInstance } from '@roe/sim';
import { useEffect, useMemo, useRef } from 'react';
import { Color, type Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { useGameStore } from '../../state/gameStore';
import { createRangeRing } from '../combat/rangeRing';
import { ownerColor } from '../units/unitColors';

/** The ring while no one holds the shrine: its own pale gold. */
const UNHELD_COLOR = new Color('#f2dc9a');
const BAR_WIDTH = 4;
const BAR_HEIGHT = 0.35;
/** The bar floats this high above the ground at the shrine. */
const BAR_LIFT = 7.5;

const barGeometry = new PlaneGeometry(1, 1).translate(0.5, 0, 0);

/**
 * One shrine's markers: a ring on the ground at its capture radius, in its holder's color
 * (pale gold while no one holds it), and a bar above it while it is being taken or drained,
 * in the color of whoever is filling it. Read from the store every frame (no React state).
 */
function ShrineMarker({ shrine, heights }: { shrine: BuildingInstance; heights: HeightField }) {
  const parts = useMemo(() => {
    const ring = createRangeRing('#f2dc9a');
    const back = new Mesh(
      barGeometry,
      new MeshBasicMaterial({ color: '#1c201c', transparent: true, opacity: 0.75 }),
    );
    const fill = new Mesh(barGeometry, new MeshBasicMaterial({ color: '#f2dc9a' }));
    back.scale.set(BAR_WIDTH, BAR_HEIGHT, 1);
    back.position.x = -BAR_WIDTH / 2;
    fill.position.set(-BAR_WIDTH / 2, 0, 0.01);
    return { ring, back, fill };
  }, []);
  useEffect(
    () => () => {
      parts.ring.mesh.geometry.dispose();
      (parts.ring.mesh.material as MeshBasicMaterial).dispose();
      (parts.back.material as MeshBasicMaterial).dispose();
      (parts.fill.material as MeshBasicMaterial).dispose();
    },
    [parts],
  );
  const barRef = useRef<Group>(null);

  useEffect(() => {
    parts.ring.show(SHRINE_RULES.captureRadius, shrine.x, shrine.z, heights);
  }, [parts, shrine, heights]);

  useFrame(({ camera }) => {
    const state = useGameStore.getState().state.shrines[shrine.id];
    if (!state) return;
    const ringMaterial = parts.ring.mesh.material as MeshBasicMaterial;
    ringMaterial.color.copy(state.owner === null ? UNHELD_COLOR : ownerColor(state.owner));
    const bar = barRef.current;
    if (!bar) return;
    const filling = state.owner ?? state.claimant;
    const moving = state.progress > 0 && state.progress < CAPTURE_TICKS;
    bar.visible = moving && filling !== null;
    if (!bar.visible) return;
    bar.quaternion.copy(camera.quaternion);
    parts.fill.scale.set((BAR_WIDTH * state.progress) / CAPTURE_TICKS, BAR_HEIGHT * 0.7, 1);
    (parts.fill.material as MeshBasicMaterial).color.copy(ownerColor(filling));
  });

  return (
    <>
      <primitive object={parts.ring.mesh} />
      <group
        ref={barRef}
        position={[shrine.x, heights.getHeightAt(shrine.x, shrine.z) + BAR_LIFT, shrine.z]}
      >
        <primitive object={parts.back} />
        <primitive object={parts.fill} />
      </group>
    </>
  );
}

/** Every shrine's ring and capture bar (shrines are public: shown through the fog too). */
export function ShrineMarkers({
  buildings,
  heights,
}: {
  buildings: readonly BuildingInstance[];
  heights: HeightField;
}) {
  const shrines = useMemo(() => buildings.filter((b) => b.type === 'shrine'), [buildings]);
  return (
    <>
      {shrines.map((shrine) => (
        <ShrineMarker key={shrine.id} shrine={shrine} heights={heights} />
      ))}
    </>
  );
}
