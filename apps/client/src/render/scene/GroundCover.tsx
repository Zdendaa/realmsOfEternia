import { useFrame } from '@react-three/fiber';
import type { Ruin } from '@roe/sim';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, MeshStandardMaterial, Vector3, type Group } from 'three';
import type { GroundCover as GroundCoverData, GroundCoverItem } from '../../world/groundCover';
import type { YardBuilding } from '../../world/villageGround';
import {
  chunkChanges,
  coverBlockers,
  coverRuins,
  keptItems,
  type CoverBlocker,
  type CoverRuin,
} from './groundCoverChanges';
import { GENERATED_GROUND, type GroundLevel } from './groundLevel';
import { createFlowerGeometry, createGrassPatchGeometry } from './groundCoverGeometry';
import { groupIntoChunks, packColors, packMatrices } from './instanceData';
import { StaticInstances } from './StaticInstances';
import { useProfilerStore } from '../../state/profilerStore';
import { useSettingsStore } from '../../state/settingsStore';
import { simClock } from '../simulation/simClock';

/** Smaller than tree chunks: ground cover is dense, so finer culling pays off. */
const CHUNK_SIZE = 40;
/**
 * Ground cover shrinks into the ground between these camera distances (in the vertex
 * shader, so nothing pops), and whole chunks beyond FADE_END are not drawn at all.
 * At the default zoom the whole screen stays within FADE_START.
 */
const FADE_START = 100;
const FADE_END = 140;
/** Close to the ground's own greens: lit like the ground, tufts read as texture. */
const TUFT_COLORS = ['#639a3a', '#568d33', '#70a340', '#839d45'];
const FLOWER_COLORS = ['#f3f0e4', '#f2cd42', '#a77bd8'];
/** Flower stems and leaves: a grass green, so clusters grow out of the meadow. */
const STEM_COLOR = new Color('#5a9134');

/** One wind clock for all ground cover (module-level, so no hook state is mutated). */
const windTime = { value: 0 };
const chunkCenter = new Vector3();
const WHITE = new Color('#ffffff');

/** Lights both sides of a blade by its stored normal, instead of flipping it for the back. */
const UPRIGHT_NORMAL_GLSL = /* glsl */ `
normal = normalize(vNormal);
nonPerturbedNormal = normal;`;

/**
 * Flower stems (`aStem` = 1): one green, and lit from straight above like grass blades
 * (flat shading would turn the thin blades black seen edge-on).
 */
const STEM_FRAGMENT_COLOR_GLSL = /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, uStemColor, vStem);`;
const STEM_FRAGMENT_NORMAL_GLSL = /* glsl */ `
if (vStem > 0.5) {
  normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  nonPerturbedNormal = normal;
}`;

/**
 * Standard material plus two cheap vertex-shader effects: wind sway proportional to
 * height, and a shrink toward the ground with camera distance. With `stemColor` the
 * geometry's `aStem` parts are drawn in that color instead of the instance color.
 */
function createGroundCoverMaterial(
  cacheKey: string,
  sway: number,
  upright: boolean,
  stemColor?: Color,
) {
  const material = new MeshStandardMaterial({
    roughness: upright ? 1 : 0.9,
    flatShading: !upright,
    side: DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTime;
    if (upright) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>\n${UPRIGHT_NORMAL_GLSL}`,
      );
    }
    if (stemColor) {
      shader.uniforms.uStemColor = { value: stemColor };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aStem;\nvarying float vStem;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStem = aStem;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec3 uStemColor;\nvarying float vStem;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n${STEM_FRAGMENT_COLOR_GLSL}`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>\n${STEM_FRAGMENT_NORMAL_GLSL}`,
        );
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 roeBase = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 roeBase = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #endif
        float roeSway = sin(uWindTime * 1.6 + roeBase.x * 0.35 + roeBase.z * 0.27) * 0.6
          + sin(uWindTime * 2.9 + roeBase.x * 0.9 - roeBase.z * 0.4) * 0.25;
        transformed.xz += vec2(1.0, 0.6) * roeSway * transformed.y * ${sway.toFixed(3)};
        transformed *= 1.0 - smoothstep(${FADE_START.toFixed(1)}, ${FADE_END.toFixed(1)}, distance(roeBase, cameraPosition));`,
      );
  };
  material.customProgramCacheKey = () => cacheKey;
  return material;
}

function packChunk(
  items: readonly GroundCoverItem[],
  palette: readonly Color[],
  groundLevel: GroundLevel,
) {
  return {
    matrices: packMatrices(items, (t) => ({
      position: [t.x, groundLevel.at(t.x, t.z, t.y) - 0.02, t.z],
      rotation: [0, t.rotation, 0],
      scale: t.scale,
    })),
    colors: packColors(items, (t, c) =>
      c.copy(palette[t.variant] ?? WHITE).multiplyScalar(0.92 + (t.scale - 0.85) * 0.25),
    ),
  };
}

/**
 * Rebuilt chunks by base chunk list, then chunk key: reused while their signature
 * (`chunkChanges`) stays the same. A new base (another world) starts a fresh cache.
 */
const rebuiltChunks = new WeakMap<
  object,
  Map<string, { signature: string; packed: ReturnType<typeof packChunk> }>
>();

/**
 * Chunks are packed once from the generated world. A chunk that a placed building's
 * flattening area touches is rebuilt (removing cover under the building and on yards,
 * re-seating the rest) only when what it depends on changes; every other chunk keeps
 * its exact objects, so their GPU buffers aren't re-uploaded.
 */
function useChunks(
  items: readonly GroundCoverItem[],
  colors: readonly string[],
  groundLevel: GroundLevel,
  blockers: readonly CoverBlocker[],
  ruins: readonly CoverRuin[],
) {
  const base = useMemo(() => {
    const palette = colors.map((c) => new Color(c));
    return groupIntoChunks(items, CHUNK_SIZE).map((chunk) => {
      const xs = chunk.items.map((t) => t.x);
      const zs = chunk.items.map((t) => t.z);
      const ys = chunk.items.map((t) => t.y);
      const bounds = {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minZ: Math.min(...zs),
        maxZ: Math.max(...zs),
      };
      const center = {
        x: (bounds.minX + bounds.maxX) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2,
        z: (bounds.minZ + bounds.maxZ) / 2,
      };
      return {
        key: chunk.key,
        items: chunk.items,
        palette,
        bounds,
        center,
        radius: Math.hypot(bounds.maxX - center.x, bounds.maxZ - center.z) + 1,
        ...packChunk(chunk.items, palette, GENERATED_GROUND),
      };
    });
  }, [items, colors]);

  return useMemo(() => {
    let cache = rebuiltChunks.get(base);
    if (!cache) rebuiltChunks.set(base, (cache = new Map()));
    const rebuilt = cache;
    return base.map((chunk) => {
      const changes = chunkChanges(chunk.bounds, blockers, ruins);
      if (changes.touching.length === 0) return chunk;
      // `groundLevel` only differs from the generated world inside touching areas, where
      // the heights follow the buildings and ruins in the signature.
      const cached = rebuilt.get(chunk.key);
      if (cached?.signature === changes.signature) return { ...chunk, ...cached.packed };
      // Nothing grows under buildings placed after the world was generated, or on their
      // gravel yards.
      const packed = packChunk(keptItems(chunk.items, changes), chunk.palette, groundLevel);
      rebuilt.set(chunk.key, { signature: changes.signature, packed });
      return { ...chunk, ...packed };
    });
  }, [base, blockers, ruins, groundLevel]);
}

interface GroundCoverProps {
  cover: GroundCoverData;
  /** Ground height lookup; ground cover is re-seated when it changes. */
  groundLevel: GroundLevel;
  /**
   * Buildings placed after world generation (without walls): ground cover on them and on
   * their gravel yards is removed. Keep the array stable while they don't change.
   */
  placed: readonly YardBuilding[];
  /** Destroyed buildings: their flattened ground stays. */
  ruins: readonly Ruin[];
}

/** Instanced grass patches and flower clusters, chunked and distance-culled; no shadows. */
export function GroundCover({ cover, groundLevel, placed, ruins }: GroundCoverProps) {
  const assets = useMemo(
    () => ({
      grassGeometry: createGrassPatchGeometry(10, 0.55),
      flowerGeometry: createFlowerGeometry(),
      grassMaterial: createGroundCoverMaterial('roe-grass-v3', 0.12, true),
      flowerMaterial: createGroundCoverMaterial('roe-flower-v3', 0.08, false, STEM_COLOR),
    }),
    [],
  );
  useEffect(() => () => Object.values(assets).forEach((asset) => asset.dispose()), [assets]);

  const blockers = useMemo(() => coverBlockers(placed), [placed]);
  const ruinAreas = useMemo(() => coverRuins(ruins), [ruins]);
  const grassChunks = useChunks(cover.tufts, TUFT_COLORS, groundLevel, blockers, ruinAreas);
  const flowerChunks = useChunks(cover.flowers, FLOWER_COLORS, groundLevel, blockers, ruinAreas);
  const chunks = useMemo(
    () => [
      ...grassChunks.map((c) => ({ ...c, geometry: 'grass' as const })),
      ...flowerChunks.map((c) => ({ ...c, geometry: 'flower' as const })),
    ],
    [grassChunks, flowerChunks],
  );
  const groupRefs = useRef<(Group | null)[]>([]);

  useFrame(({ camera }) => {
    windTime.value += simClock.delta;
    // The dev panel can switch grass or flowers off (profiling).
    const shown = useProfilerStore.getState();
    const { lowQuality } = useSettingsStore.getState();
    // Skip whole chunks that are entirely beyond the fade-out distance.
    chunks.forEach((chunk, i) => {
      const group = groupRefs.current[i];
      if (!group) return;
      chunkCenter.set(chunk.center.x, chunk.center.y, chunk.center.z);
      group.visible =
        !lowQuality &&
        (chunk.geometry === 'grass' ? shown.grass : shown.flowers) &&
        camera.position.distanceTo(chunkCenter) - chunk.radius < FADE_END;
    });
  });

  return (
    <>
      {chunks.map((chunk, i) => (
        <group
          key={`${chunk.geometry}${chunk.key}`}
          ref={(group) => {
            groupRefs.current[i] = group;
          }}
        >
          <StaticInstances
            geometry={chunk.geometry === 'grass' ? assets.grassGeometry : assets.flowerGeometry}
            material={chunk.geometry === 'grass' ? assets.grassMaterial : assets.flowerMaterial}
            matrices={chunk.matrices}
            colors={chunk.colors}
            castShadow={false}
          />
        </group>
      ))}
    </>
  );
}
