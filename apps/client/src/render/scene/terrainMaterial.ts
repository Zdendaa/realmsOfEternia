import { MeshStandardMaterial, type IUniform } from 'three';
import { VALUE_NOISE_GLSL } from '../shaders/noise.glsl';
import { TERRAIN_FACETS, type TerrainFacets } from './atmosphere';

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
}

/** The terrain material, with its facet uniforms (live: changing a value needs no recompile). */
export function createTerrainMaterial(playableHalf: number): {
  material: MeshStandardMaterial;
  uniforms: TerrainMaterialUniforms;
} {
  const [all, mountains] = facetStrengths(TERRAIN_FACETS);
  const uniforms: TerrainMaterialUniforms = {
    uFacetAll: { value: all },
    uFacetMountains: { value: mountains },
    uRoePlayableHalf: { value: playableHalf },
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
        ${VALUE_NOISE_GLSL}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${DETAIL_GLSL}`)
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>\n${FACET_GLSL}`,
      );
  };
  // Patched shaders must not share a cached program with plain standard materials.
  material.customProgramCacheKey = () => 'roe-terrain-detail-v3';
  // Exposed for dev scripts that compare the facet modes on the live scene.
  material.userData.roeUniforms = uniforms;
  return { material, uniforms };
}
