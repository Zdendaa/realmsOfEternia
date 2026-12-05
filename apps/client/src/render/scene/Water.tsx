import { useFrame } from '@react-three/fiber';
import type { HeightField, WaterMap } from '@roe/shared';
import { useEffect, useMemo, useRef } from 'react';
import { Color, ShaderMaterial, type Mesh, UniformsLib, UniformsUtils } from 'three';
import { VALUE_NOISE_GLSL } from '../shaders/noise.glsl';
import { useProfilerStore } from '../../state/profilerStore';
import { simClock } from '../simulation/simClock';
import { buildWaterGeometry } from './waterGeometry';

/** Depth (world units) at which the water reaches its deepest color. */
const FULL_DEPTH = 2.2;

const vertexShader = /* glsl */ `
attribute float aDepth;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vDepth = aDepth;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uFoam;
uniform float uTime;
uniform float uFullDepth;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_fragment>
${VALUE_NOISE_GLSL}
void main() {
  float depth = max(vDepth, 0.0);
  float deep = smoothstep(0.0, uFullDepth, depth);
  // Calm open water: just the depth gradient, no surface pattern.
  vec3 color = mix(uShallow, uDeep, deep);

  // Thin foam line along the shore. Its position (in depth) breathes slowly in and
  // out, phase-shifted along the shore, like lapping water. It never travels along
  // its own length, and broken segments keep it from looking ruled.
  vec2 p = vWorld.xz;
  float phase = roeNoise(p * 0.12) * 6.2832;
  float edge = 0.07 + 0.035 * sin(uTime * 0.9 + phase);
  float line = 1.0 - smoothstep(0.0, 0.055, abs(depth - edge));
  float broken = smoothstep(0.25, 0.6, roeNoise(p * 0.7));
  float foam = line * mix(0.55, 1.0, broken);
  color = mix(color, uFoam, foam * 0.5);

  // Fade out over the last 0.25 units of depth, hiding the jagged terrain intersection;
  // the foam line stays visible on top of that fade.
  float alpha = mix(0.62, 0.93, deep) * smoothstep(0.0, 0.25, depth);
  alpha = max(alpha, foam * 0.55);
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

interface WaterProps {
  water: Pick<WaterMap, 'lakes' | 'sea'>;
  heights: HeightField;
}

/** Stylized low-poly water: calm depth gradient and a thin, gently moving shoreline foam line. */
export function Water({ water, heights }: WaterProps) {
  const { lakes, sea } = water;
  const geometry = useMemo(() => buildWaterGeometry(lakes, sea, heights), [lakes, sea, heights]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: UniformsUtils.merge([
          UniformsLib.fog,
          {
            uShallow: { value: new Color('#4f9c95') },
            uDeep: { value: new Color('#1d4f63') },
            uFoam: { value: new Color('#cfe3d6') },
            uTime: { value: 0 },
            uFullDepth: { value: FULL_DEPTH },
          },
        ]),
        transparent: true,
        depthWrite: false,
        fog: true,
      }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  const meshRef = useRef<Mesh>(null);
  useFrame(() => {
    const { delta } = simClock;
    // The dev panel can switch the water off (profiling).
    if (meshRef.current) meshRef.current.visible = useProfilerStore.getState().water;
    const surface = meshRef.current?.material;
    if (surface instanceof ShaderMaterial && surface.uniforms.uTime) {
      surface.uniforms.uTime.value += delta;
    }
  });

  if (lakes.length === 0 && !sea) return null;
  return <mesh ref={meshRef} geometry={geometry} material={material} />;
}
