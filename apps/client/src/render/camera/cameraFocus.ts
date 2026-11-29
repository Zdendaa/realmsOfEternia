/**
 * The ground point the camera looks at, written every frame by `RtsCameraControls`.
 * A plain module value (it changes every frame); UI that needs "where the player is
 * looking" (the dev spawn panel) reads it.
 */
export const cameraFocus = { x: 0, z: 0 };

/**
 * The same point with the camera's distance from it and its right direction on the
 * ground: where sound is heard from. Written every frame with the focus.
 */
export const cameraEar = { x: 0, z: 0, distance: 50, rightX: 1, rightZ: 0 };
