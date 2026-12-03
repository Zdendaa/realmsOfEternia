import { Object3D, Vector3 } from 'three';

/** The id of the building in the picture (even: the first model of those with two). */
export const ICON_BUILDING_ID = 1_000_000;

/** Where the camera looks from, the same for every icon. */
export const VIEW_FROM = new Vector3(0.62, 0.6, 1).normalize();

/** Turns an object's front (+Z) to the camera, upright in the picture. */
const facing = new Object3D();
facing.lookAt(VIEW_FROM);
export const TO_CAMERA = facing.quaternion;
