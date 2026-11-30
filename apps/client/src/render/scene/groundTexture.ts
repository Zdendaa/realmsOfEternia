import { DataTexture, LinearFilter, RedFormat, UnsignedByteType } from 'three';
import {
  copyGroundMask,
  stampShape,
  yardShape,
  type GroundMask,
  type YardBuilding,
} from '../../world/villageGround';

/**
 * The village ground mask on the GPU: a copy of the world's mask that gains the yards of
 * new buildings. A new yard uploads the whole mask again (about 1–1.6 MB, only when a
 * building appears): three.js supports partial uploads for four-channel textures only.
 * No mipmaps: a distance field stays sharp with linear filtering at every zoom the camera
 * allows.
 */
export function createGroundTexture(initial: GroundMask) {
  const mask = copyGroundMask(initial);
  const texture = new DataTexture(mask.data, mask.texels, mask.texels, RedFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;

  return {
    texture,
    addYard(building: YardBuilding) {
      const shape = yardShape(building);
      if (!shape || !stampShape(mask, shape)) return;
      texture.needsUpdate = true;
    },
  };
}
