import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import { buildPavingPattern, PAVING_PATTERN } from '../../world/pavingPattern';
import {
  copyGroundMask,
  stampShape,
  yardShape,
  type GroundMask,
  type YardBuilding,
} from '../../world/villageGround';
import { doorstepPaving, stampPaving } from '../../world/villagePaving';

function maskLayerTexture(data: Uint8Array<ArrayBuffer>, texels: number) {
  const texture = new DataTexture(data, texels, texels, RedFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The village ground mask on the GPU: a copy of the world's mask that gains the yards and
 * doorsteps of new buildings. A change uploads its whole layer again (about 1–1.6 MB, only
 * when a building appears): three.js supports partial uploads for four-channel textures
 * only. No mipmaps: both layers stay sharp with linear filtering at every zoom the camera
 * allows.
 */
export function createGroundTexture(initial: GroundMask) {
  const mask = copyGroundMask(initial);
  const gravel = maskLayerTexture(mask.data, mask.texels);
  const paving = maskLayerTexture(mask.paving, mask.texels);

  return {
    gravel,
    paving,
    addBuilding(building: YardBuilding) {
      const yard = yardShape(building);
      if (yard && stampShape(mask, yard)) gravel.needsUpdate = true;
      const doorstep = doorstepPaving(building);
      if (doorstep && stampPaving(mask, doorstep)) paving.needsUpdate = true;
    },
    dispose() {
      gravel.dispose();
      paving.dispose();
    },
  };
}

/**
 * The repeating cobble pattern (see `buildPavingPattern`). Half floats: the stone centers
 * must be precise. No mipmaps, as tones and offsets of different stones must not average;
 * the shader fades the pattern out before it gets finer than the pixels.
 */
export function createPavingPatternTexture(seed: number) {
  const { texels } = PAVING_PATTERN;
  const values = buildPavingPattern(seed);
  const data = new Uint16Array(values.length);
  values.forEach((value, i) => {
    data[i] = DataUtils.toHalfFloat(value);
  });
  const texture = new DataTexture(data, texels, texels, RGBAFormat, HalfFloatType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
