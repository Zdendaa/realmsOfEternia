import { useFrame } from '@react-three/fiber';
import { COMBAT_PRESENTATION } from '@roe/game-data';
import { useEffect, useMemo } from 'react';
import {
  CanvasTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  type PerspectiveCamera,
} from 'three';
import { drawFightBadge, FIGHT_PULSE_MS, FIGHT_RING_COLOR } from '../../combat/fightBadge';
import { activeFights } from '../../combat/fightWatch';
import { useGameStore } from '../../state/gameStore';
import { addOverlay } from '../fog/overlay';

/** The badge keeps this size on screen (CSS pixels), however far the camera is. */
const BADGE_PIXELS = 38;
/** How high above the ground it floats: clear of the fighters and their health bars. */
const BADGE_HEIGHT = 5;
/** The ground ring grows from the first radius to the second with each pulse. */
const RING_FROM = 2.5;
const RING_TO = 7;
const TEXTURE_PIXELS = 128;

/** A fixed pool of markers (a pulsing ring and a badge), moved onto the fights. */
function createMarkers() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEXTURE_PIXELS;
  const half = TEXTURE_PIXELS / 2;
  drawFightBadge(canvas.getContext('2d') as CanvasRenderingContext2D, half, half, half - 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const ringGeometry = new RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
  // Drawn over everything, so no roof or tree hides a fight.
  const onTop = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false };

  const markers = Array.from({ length: COMBAT_PRESENTATION.markers.maxMarkers }, () => {
    const ring = new Mesh(
      ringGeometry,
      new MeshBasicMaterial({ ...onTop, color: FIGHT_RING_COLOR, side: DoubleSide }),
    );
    const badge = new Sprite(
      new SpriteMaterial({ ...onTop, map: texture, sizeAttenuation: false }),
    );
    ring.visible = badge.visible = false;
    ring.frustumCulled = false;
    return { ring, badge };
  });

  return {
    objects: markers.flatMap(({ ring, badge }) => [ring, badge]),
    update(now: number, screenScale: number) {
      const fights = activeFights();
      const { heights } = useGameStore.getState();
      const phase = (now % FIGHT_PULSE_MS) / FIGHT_PULSE_MS;
      markers.forEach(({ ring, badge }, i) => {
        const fight = fights[i];
        ring.visible = badge.visible = fight !== undefined;
        if (!fight) return;
        const y = heights.getHeightAt(fight.x, fight.z);
        const radius = RING_FROM + (RING_TO - RING_FROM) * phase;
        ring.position.set(fight.x, y + 0.3, fight.z);
        ring.scale.set(radius, 1, radius);
        ring.material.opacity = 0.85 * (1 - phase) * fight.strength;
        badge.position.set(fight.x, y + BADGE_HEIGHT, fight.z);
        badge.scale.setScalar(screenScale * (1 + 0.08 * Math.sin(phase * Math.PI * 2)));
        badge.material.opacity = 0.95 * fight.strength;
      });
    },
    dispose() {
      texture.dispose();
      ringGeometry.dispose();
      for (const { ring, badge } of markers) {
        ring.material.dispose();
        badge.material.dispose();
      }
    },
  };
}

/**
 * Marks where the player's units and buildings are fighting: a badge of crossed swords
 * over a pulsing red ring, on top of the fog like command markers.
 */
export function FightMarkers() {
  const markers = useMemo(() => createMarkers(), []);
  useEffect(() => {
    const removers = markers.objects.map(addOverlay);
    return () => {
      for (const remove of removers) remove();
      markers.dispose();
    };
  }, [markers]);
  useFrame(({ camera, size }) => {
    const { fov } = camera as PerspectiveCamera;
    // For a sprite that doesn't shrink with distance: scale per screen height.
    const screenScale = (BADGE_PIXELS * 2 * Math.tan((fov * Math.PI) / 360)) / size.height;
    markers.update(performance.now(), screenScale);
  });

  return (
    <>
      {markers.objects.map((object) => (
        <primitive key={object.uuid} object={object} />
      ))}
    </>
  );
}
