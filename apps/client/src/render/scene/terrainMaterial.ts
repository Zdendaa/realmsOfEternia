import { Color, MeshStandardMaterial, type IUniform, type Texture } from 'three';
import { PAVING_PATTERN } from '../../world/pavingPattern';
import { GROUND_LOOK } from '../../world/villageGround';
import { VALUE_NOISE_GLSL } from '../shaders/noise.glsl';
import { TERRAIN_FACETS, type TerrainFacets } from './atmosphere';

/** The village gravel: a light warm sand between the KayKit road and plaster tones. */
const GRAVEL = '#c4a578';
/** The darker rim along its edge, and the shade of the small pebbles in it. */
const GRAVEL_RIM = '#8a7452';
/** Width of that rim in world units. */
const RIM_WIDTH = 0.16;

/** Paving stones, from light to dark: the grey of the walls and foundations, toned down. */
const STONE_LIGHT = '#a5a498';
const STONE_DARK = '#8b8c83';
/** The bed in the joints, between the stones and the gravel in lightness. */
const MORTAR = '#85796a';

const TEXELS_PER_UNIT = (PAVING_PATTERN.texels / PAVING_PATTERN.tile).toFixed(1);

/** The warp that bends the pattern's joints, in world units at a point. */
const warpGlsl = (at: string) =>
  `(vec2(roeNoise(${at} * 0.85), roeNoise(${at} * 0.85 + 31.7)) - 0.5) * 0.22`;

/**
 * Lays cobbles over the gravel's `color`. Each stone of the repeating pattern is drawn
 * whole if the paving strength at its center beats the stone's own threshold, so edges are
 * made of whole stones, and where the strength falls (a street running out) stones drop out
 * one by one and get smaller. Where stones get close to pixel size the pattern fades into
 * its average, so it can't shimmer when the camera moves.
 */
const PAVING_GLSL = /* glsl */ `
{
  float strength = texture2D(uRoePaving, roeUv).r;
  // A gentle warp bends the joints, so the packing grid doesn't show.
  vec2 warped = p + ${warpGlsl('p')};
  // Which stone this is comes from the nearest texel, never blended with a neighbour's;
  // only the distance to its edge is filtered.
  vec2 texel = floor(warped * ${TEXELS_PER_UNIT});
  vec4 stone = texelFetch(uRoePavingPattern, ivec2(mod(texel, ${PAVING_PATTERN.texels.toFixed(1)})), 0);
  float edgeDistance = texture2D(uRoePavingPattern, warped / ${PAVING_PATTERN.tile.toFixed(1)}).r;
  vec2 center = (texel + 0.5) / ${TEXELS_PER_UNIT} + stone.ba;
  vec2 centerWorld = center - ${warpGlsl('center')};
  float atCenter = texture2D(uRoePaving, centerWorld / (2.0 * uRoePlayableHalf) + 0.5).r;
  float pixel = length(fwidth(p));
  float detail = 1.0 - smoothstep(0.1, 0.26, pixel);

  vec3 flatPaving = mix(uRoeMortar, mix(uRoeStoneDark, uRoeStoneLight, 0.5), 0.78);
  vec3 farColor = mix(color, flatPaving, smoothstep(0.15, 0.85, strength));
  float aa = clamp(pixel * 0.6, 0.008, 0.12);
  // Solid paving has a continuous bed; elsewhere each stone brings its own thin joint.
  vec3 nearColor = mix(color, uRoeMortar, smoothstep(0.94, 0.99, strength));
  if (atCenter > 0.2 + 0.6 * fract(stone.g * 7.31)) {
    float edge = edgeDistance - (1.0 - atCenter) * 0.07;
    nearColor = mix(nearColor, uRoeMortar, smoothstep(-0.048 - aa, -0.048 + aa, edge) * 0.8);
    vec3 tone = mix(uRoeStoneDark, uRoeStoneLight, stone.g);
    // A few warmer stones tie the paving to the gravel.
    tone = mix(tone, color, step(0.8, fract(stone.g * 3.77)) * 0.28);
    tone *= 1.0 + (roeNoise(p * 3.1) - 0.5) * 0.07;
    // A slightly darker border, like the bevel of the pack's stones.
    tone *= 0.9 + 0.1 * smoothstep(0.0, 0.09, edge);
    nearColor = mix(nearColor, tone, smoothstep(-aa, aa, edge));
  }
  color = mix(farColor, nearColor, detail);
}
`;

/**
 * Lays the village gravel over the ground colors from the distance field in
 * `uRoeGround`: a crisp antialiased edge at any zoom, a darker rim just inside it, broad
 * soft tone patches, and small flat pebbles that fade out with camera distance.
 */
const GRAVEL_GLSL = /* glsl */ `
{
  vec2 p = vRoeWorld.xz;
  vec2 roeUv = p / (2.0 * uRoePlayableHalf) + 0.5;
  if (all(greaterThan(roeUv, vec2(0.0))) && all(lessThan(roeUv, vec2(1.0)))) {
    float d = (texture2D(uRoeGround, roeUv).r - 0.5) * ${(2 * GROUND_LOOK.maxDistance).toFixed(1)};
    float aa = clamp(fwidth(d) * 0.75, 0.01, 0.4);
    float cover = smoothstep(-aa, aa, d);
    if (cover > 0.0) {
      float rim = 1.0 - smoothstep(${RIM_WIDTH.toFixed(2)} - aa, ${RIM_WIDTH.toFixed(2)} + aa, d);
      vec3 gravel = uRoeGravel * (1.0 + (roeNoise(p * 0.45) - 0.5) * 0.1);
      // At most one pebble per cell, kept inside it, so no neighbours need sampling.
      vec2 cell = floor(p * 2.4);
      float pick = roeHash(cell);
      if (pick > 0.72) {
        vec2 center = 0.3 + 0.4 * vec2(roeHash(cell + 17.0), roeHash(cell + 43.0));
        float stone = length((fract(p * 2.4) - center) * vec2(1.0, 1.35));
        float size = 0.13 + 0.14 * roeHash(cell + 91.0);
        float edge = clamp(fwidth(p.x) * 2.4, 0.02, 0.2);
        float near = 1.0 - smoothstep(35.0, 70.0, length(vViewPosition));
        vec3 tone = pick > 0.87 ? gravel * 1.16 : mix(gravel, uRoeGravelRim, 0.55);
        gravel = mix(gravel, tone, (1.0 - smoothstep(size - edge, size + edge, stone)) * near);
      }
      vec3 color = mix(gravel, uRoeGravelRim, rim);
      ${PAVING_GLSL}
      diffuseColor.rgb = mix(diffuseColor.rgb, color, cover);
    }
  }
}
`;

/**
 * Modulates the vertex colors with world-space noise so the ground isn't flat plastic:
 * a faint broad variation (~5 units) and fine tufts (~1 unit) that fade out with
 * camera distance. Kept subtle: instanced grass tufts carry the visible detail. Vertex-color zones stay the base.
 */
const DETAIL_GLSL = /* glsl */ `
{
  vec2 p = vRoeWorld.xz;
  float fineFade = 1.0 - smoothstep(45.0, 140.0, length(vViewPosition));
  float broad = roeNoise(p * 0.19) - 0.5;
  float fine = (roeNoise(p * 0.95) - 0.5) * 0.6 + (roeNoise(p * 2.3) - 0.5) * 0.4;
  diffuseColor.rgb *= 1.0 + broad * 0.04 + fine * 0.06 * fineFade;
}
`;

/**
 * Faceted low-poly look: the lighting normal is bent toward the normal of the coarse facet
 * the point lies in (`aFacetNormal`, a FACET_SIZE lattice baked by the terrain geometry),
 * so whole facets shade flat while the mesh, its colors and its region updates stay as
 * they are. `uFacetAll` facets everything; otherwise `uFacetMountains` facets the border
 * ring (beyond the playable area's edge) and steep slopes inside it.
 */
const FACET_GLSL = /* glsl */ `
{
  vec3 roeFlat = normalize(vRoeFacet);
  vec2 roeOut = max(abs(vRoeWorld.xz) - uRoePlayableHalf, 0.0);
  float roeBorder = smoothstep(0.0, 8.0, max(roeOut.x, roeOut.y));
  float roeSteep = smoothstep(0.86, 0.74, vRoeUp);
  float roeFacet = max(uFacetAll, uFacetMountains * max(roeBorder, roeSteep));
  normal = normalize(mix(normal, roeFlat, roeFacet));
  nonPerturbedNormal = normal;
}
`;

/** Facet strengths for a mode: [everywhere, mountains and steep slopes]. */
export function facetStrengths(mode: TerrainFacets): [number, number] {
  if (mode === 'all') return [1, 1];
  if (mode === 'mountains') return [0, 1];
  return [0, 0];
}

export interface TerrainMaterialUniforms {
  uFacetAll: IUniform<number>;
  uFacetMountains: IUniform<number>;
  uRoePlayableHalf: IUniform<number>;
  uRoeGround: IUniform<Texture>;
  uRoeGravel: IUniform<Color>;
  uRoeGravelRim: IUniform<Color>;
  uRoePaving: IUniform<Texture>;
  uRoePavingPattern: IUniform<Texture>;
  uRoeStoneLight: IUniform<Color>;
  uRoeStoneDark: IUniform<Color>;
  uRoeMortar: IUniform<Color>;
}

/**
 * The terrain material, with its facet and gravel uniforms (live: changing a value needs no
 * recompile). `ground` holds the village gravel and paving over the playable area.
 */
export function createTerrainMaterial(
  playableHalf: number,
  ground: { gravel: Texture; paving: Texture },
  pavingPattern: Texture,
): {
  material: MeshStandardMaterial;
  uniforms: TerrainMaterialUniforms;
} {
  const [all, mountains] = facetStrengths(TERRAIN_FACETS);
  const uniforms: TerrainMaterialUniforms = {
    uFacetAll: { value: all },
    uFacetMountains: { value: mountains },
    uRoePlayableHalf: { value: playableHalf },
    uRoeGround: { value: ground.gravel },
    uRoePaving: { value: ground.paving },
    uRoePavingPattern: { value: pavingPattern },
    uRoeStoneLight: { value: new Color(STONE_LIGHT) },
    uRoeStoneDark: { value: new Color(STONE_DARK) },
    uRoeMortar: { value: new Color(MORTAR) },
    uRoeGravel: { value: new Color(GRAVEL) },
    uRoeGravelRim: { value: new Color(GRAVEL_RIM) },
  };
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aFacetNormal;\nvarying vec3 vRoeWorld;\nvarying float vRoeUp;\nvarying vec3 vRoeFacet;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRoeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRoeUp = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz).y;
        vRoeFacet = normalize(normalMatrix * aFacetNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRoeWorld;
        varying float vRoeUp;
        varying vec3 vRoeFacet;
        uniform float uFacetAll;
        uniform float uFacetMountains;
        uniform float uRoePlayableHalf;
        uniform sampler2D uRoeGround;
        uniform vec3 uRoeGravel;
        uniform vec3 uRoeGravelRim;
        uniform sampler2D uRoePaving;
        uniform sampler2D uRoePavingPattern;
        uniform vec3 uRoeStoneLight;
        uniform vec3 uRoeStoneDark;
        uniform vec3 uRoeMortar;
        ${VALUE_NOISE_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>\n${GRAVEL_GLSL}\n${DETAIL_GLSL}`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>\n${FACET_GLSL}`,
      );
  };
  // Patched shaders must not share a cached program with plain standard materials.
  material.customProgramCacheKey = () => 'roe-terrain-ground-v5';
  // Exposed for dev scripts that compare the facet modes on the live scene.
  material.userData.roeUniforms = uniforms;
  return { material, uniforms };
}
