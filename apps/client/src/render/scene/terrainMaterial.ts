import { Color, MeshStandardMaterial, type IUniform, type Texture } from 'three';
import { GROUND_LOOK } from '../../world/villageGround';
import { VALUE_NOISE_GLSL } from '../shaders/noise.glsl';
import { TERRAIN_FACETS, type TerrainFacets } from './atmosphere';

/** The village gravel: a light warm sand between the KayKit road and plaster tones. */
const GRAVEL = '#c4a578';
/** The darker rim along its edge, and the shade of the small pebbles in it. */
const GRAVEL_RIM = '#8a7452';
/** Width of that rim in world units. */
const RIM_WIDTH = 0.16;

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
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(gravel, uRoeGravelRim, rim), cover);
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
}

/**
 * The terrain material, with its facet and gravel uniforms (live: changing a value needs no
 * recompile). `ground` is the village distance field over the playable area.
 */
export function createTerrainMaterial(
  playableHalf: number,
  ground: Texture,
): {
  material: MeshStandardMaterial;
  uniforms: TerrainMaterialUniforms;
} {
  const [all, mountains] = facetStrengths(TERRAIN_FACETS);
  const uniforms: TerrainMaterialUniforms = {
    uFacetAll: { value: all },
    uFacetMountains: { value: mountains },
    uRoePlayableHalf: { value: playableHalf },
    uRoeGround: { value: ground },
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
  material.customProgramCacheKey = () => 'roe-terrain-ground-v4';
  // Exposed for dev scripts that compare the facet modes on the live scene.
  material.userData.roeUniforms = uniforms;
  return { material, uniforms };
}
