import { useFrame, useThree } from '@react-three/fiber';
import { VISION_CELL, type Vision } from '@roe/sim';
import { useEffect, useMemo } from 'react';
import {
  DataTexture,
  DepthStencilFormat,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type IUniform,
  type Object3D,
  type WebGLRenderer,
  UnsignedInt248Type,
} from 'three';
import { useProfilerStore } from '../../state/profilerStore';
import { useSettingsStore } from '../../state/settingsStore';
import { FOG_LOOK } from './fogLook';
import { localVision } from './knowledge';
import { OVERLAY_LAYER, overlayObjects, overlayUniforms } from './overlay';

/** How fast the drawn fog follows the vision (per second): reveals and hides in ~0.3 s. */
const FADE_RATE = 7;
/** Fog texture values: never seen, explored, visible. */
const UNEXPLORED = 0;
const EXPLORED = 0.5;
const VISIBLE = 1;

/**
 * The fog texture: one texel per vision cell (R8, row 0 at the grid's -Z edge), linear
 * filtering for soft edges. `update` eases the drawn values toward the vision\'s, and
 * uploads only while something changes.
 */
function createFogTexture(vision: Vision) {
  const cells = vision.columns * vision.rows;
  const target = new Float32Array(cells);
  const shown = new Float32Array(cells);
  const bytes = new Uint8Array(cells);
  const texture = new DataTexture(bytes, vision.columns, vision.rows, RedFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  let version = -1;
  let reveal: boolean | null = null;
  let settling = true;

  return {
    texture,
    update(delta: number, revealAll: boolean) {
      if (vision.version !== version || revealAll !== reveal) {
        version = vision.version;
        reveal = revealAll;
        for (let i = 0; i < cells; i++) {
          target[i] = revealAll
            ? VISIBLE
            : (vision.counts[i] ?? 0) > 0
              ? VISIBLE
              : vision.explored[i]
                ? EXPLORED
                : UNEXPLORED;
        }
        settling = true;
      }
      if (!settling) return;
      const step = Math.min(1, delta * FADE_RATE);
      let moving = false;
      for (let i = 0; i < cells; i++) {
        const goal = target[i] as number;
        let value = shown[i] as number;
        if (value !== goal) {
          value += (goal - value) * step;
          if (Math.abs(goal - value) < 0.004) value = goal;
          else moving = true;
          shown[i] = value;
          bytes[i] = Math.round(value * 255);
        }
      }
      texture.needsUpdate = true;
      settling = moving;
    },
    dispose() {
      texture.dispose();
    },
  };
}

/**
 * Darkens the rendered scene by the fog: world position from depth, then the fog
 * texture at that point. Unexplored is black, explored is a little dimmer and less
 * colorful (`FOG_LOOK`), visible is untouched; outside the map grid (the border mountains) counts as explored, and the sky
 * (depth 1) is left alone. Tone mapping and the sRGB conversion happen here, as the scene
 * is rendered to a linear target first.
 */
function createFogMaterial(fog: DataTexture, vision: Vision) {
  const size = vision.columns * VISION_CELL;
  return new ShaderMaterial({
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      tFog: { value: fog },
      uProjectionInverse: { value: null },
      uCameraWorld: { value: null },
      uGrid: { value: [vision.originX, vision.originZ, size, size] },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform sampler2D tFog;
      uniform mat4 uProjectionInverse;
      uniform mat4 uCameraWorld;
      uniform vec4 uGrid;
      varying vec2 vUv;
      void main() {
        vec4 color = texture2D(tColor, vUv);
        float depth = texture2D(tDepth, vUv).x;
        if (depth < 1.0) {
          vec4 view = uProjectionInverse * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
          view /= view.w;
          vec3 world = (uCameraWorld * view).xyz;
          vec2 grid = (world.xz - uGrid.xy) / uGrid.zw;
          bool inside = all(greaterThanEqual(grid, vec2(0.0))) && all(lessThanEqual(grid, vec2(1.0)));
          float v = inside ? texture2D(tFog, grid).r : ${EXPLORED.toFixed(2)};
          // Black → explored (0.5) → visible (1); explored is also less colorful.
          float unseen = clamp(v * 2.0, 0.0, 1.0);
          float seen = clamp(v * 2.0 - 1.0, 0.0, 1.0);
          float light = mix(unseen * ${FOG_LOOK.exploredLight.toFixed(3)}, 1.0, seen);
          float saturation = mix(${FOG_LOOK.exploredSaturation.toFixed(3)}, 1.0, seen);
          float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
          color.rgb = mix(vec3(luma), color.rgb, saturation) * light;
        }
        gl_FragColor = color;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Draws the overlay objects (`fog/overlay.ts`) on top of the fogged image, hidden where
 * the scene's depth is in front of them. The screen's own depth was just cleared, so
 * their depth test passes; their shaders test against `depth` instead.
 */
function renderOverlay(gl: WebGLRenderer, camera: Camera, depth: DepthTexture) {
  if (![...overlayObjects].some((o) => o.visible)) return;
  overlayUniforms.uSceneDepth.value = depth;
  overlayUniforms.uUseSceneDepth.value = 1;
  gl.getDrawingBufferSize(overlayUniforms.uViewport.value);
  const autoClear = gl.autoClear;
  const mask = camera.layers.mask;
  gl.autoClear = false;
  camera.layers.set(OVERLAY_LAYER);
  for (const object of overlayObjects) if (object.visible) gl.render(object, camera);
  camera.layers.mask = mask;
  gl.autoClear = autoClear;
}

/**
 * Multisampling of the scene target, by pixel ratio. This is the scene's only
 * antialiasing (the canvas has none). On dense screens edges are already fine and samples
 * cost the most (S2 in perf-audit-4p.md). Dense starts at 1.5, not 2: a Retina screen at
 * 90 % browser zoom (1.8) or Windows scaling of 150–175 % drew near-Retina sizes with 4×
 * samples, 1.2–1.3 ms slower than at pixel ratio 2 (fix 7 in perf-plan.md).
 */
const SCENE_SAMPLES = { standard: 4, highDensity: 0 } as const;
const DENSE_PIXEL_RATIO = 1.5;
const samplesFor = (pixelRatio: number) =>
  pixelRatio >= DENSE_PIXEL_RATIO ? SCENE_SAMPLES.highDensity : SCENE_SAMPLES.standard;

/** The pass's GPU objects and its per-frame render (a plain object, outside React). */
function createFogPass(vision: Vision, stencil: boolean) {
  const fog = createFogTexture(vision);
  const material = createFogMaterial(fog.texture, vision);
  const uniforms = material.uniforms as Record<string, IUniform>;
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const screen = new Scene();
  screen.add(quad);
  const screenCamera = new OrthographicCamera();
  // Depth with stencil: units mark where they are drawn, so own units' x-ray silhouettes
  // never cover a unit in view (`makeBakedSkinXrayMaterial`). Without silhouettes (dev
  // profiling), plain depth.
  const depthTexture = stencil
    ? new DepthTexture(1, 1, UnsignedInt248Type)
    : new DepthTexture(1, 1);
  if (stencil) depthTexture.format = DepthStencilFormat;
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    samples: SCENE_SAMPLES.standard,
    depthTexture,
    stencilBuffer: stencil,
  });

  return {
    setSize(width: number, height: number, pixelRatio: number, lowQuality: boolean) {
      // Low quality draws below the dense ratio and must not pay for samples instead.
      const samples = lowQuality ? 0 : samplesFor(pixelRatio);
      if (target.samples !== samples) {
        // Takes effect when the target is set up again on its next use.
        target.samples = samples;
        target.dispose();
      }
      target.setSize(width, height);
    },
    render(gl: WebGLRenderer, scene: Object3D, camera: Camera, delta: number, reveal: boolean) {
      fog.update(delta, reveal);
      (uniforms.tColor as IUniform).value = target.texture;
      (uniforms.tDepth as IUniform).value = depthTexture;
      (uniforms.uProjectionInverse as IUniform).value = camera.projectionMatrixInverse;
      (uniforms.uCameraWorld as IUniform).value = camera.matrixWorld;
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      gl.render(screen, screenCamera);
      renderOverlay(gl, camera, depthTexture);
    },
    dispose() {
      fog.dispose();
      material.dispose();
      quad.geometry.dispose();
      depthTexture.dispose();
      target.dispose();
    },
  };
}

/**
 * The fog of war over the whole scene: takes over rendering (frame priority 1), draws
 * the scene into a multisampled linear target with a depth texture, then the fog pass
 * to the screen. Covers every material at once (terrain, trees, buildings, ruins,
 * water). Units the player can't see are not drawn at all (see `UnitFrameDriver`).
 * Command markers are drawn after it, undarkened (`renderOverlay`).
 */
export function FogPass() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const pixelRatio = useThree((s) => s.viewport.dpr);
  // The dev panel's silhouettes switch takes the stencil buffer away too (profiling).
  const stencil = useProfilerStore((s) => s.silhouettes);
  const lowQuality = useSettingsStore((s) => s.lowQuality);
  const pass = useMemo(() => {
    const vision = localVision();
    return vision ? createFogPass(vision, stencil) : null;
  }, [stencil]);

  useEffect(() => {
    const drawing = gl.getDrawingBufferSize(new Vector2());
    pass?.setSize(drawing.x, drawing.y, pixelRatio, lowQuality);
    // The pixel ratio changes the drawing buffer too (a window moved to another screen).
  }, [gl, size, pixelRatio, pass, lowQuality]);
  useEffect(() => () => pass?.dispose(), [pass]);

  useFrame(({ scene, camera }, delta) => {
    if (pass) pass.render(gl, scene, camera, delta, useSettingsStore.getState().revealMap);
    else {
      // No fog: the overlay is drawn with the scene, with the normal depth test.
      camera.layers.enable(OVERLAY_LAYER);
      gl.render(scene, camera);
      camera.layers.disable(OVERLAY_LAYER);
    }
  }, 1);

  return null;
}
