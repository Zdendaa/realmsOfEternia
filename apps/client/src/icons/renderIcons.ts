import { createRoot, extend, type RootState } from '@react-three/fiber';
import { ICON_IDS, type IconId, type UnitKind } from '@roe/game-data';
import type { FieldState } from '@roe/sim';
import { createElement } from 'react';
import * as THREE from 'three';
import { ATMOSPHERE } from '../render/scene/atmosphere';
import { renderedUnitList } from '../render/units/renderedUnits';
import { useGameStore } from '../state/gameStore';
import { LOCAL_PLAYER } from '../state/matchConfig';
import { fitView, FULL_VIEW, pictureBounds } from './fitView';
import { ICON_BUILDING_ID, VIEW_FROM } from './stage';
import { IconStage } from './IconStage';

/** Drawn this big and scaled down to `ICON_SIZE`, for smooth edges. */
const DRAW_SIZE = 768;
const ICON_SIZE = 128;
/** The camera sees this far to each side of the middle before it closes in (the castle fits). */
const REACH = 16;
/** Each pass closes in on what the last one saw: small subjects need a second look. */
const FIT_PASSES = 3;
/** Brighter than in the game: icons are small and stand on dark panels. */
const EXPOSURE = ATMOSPHERE.toneMappingExposure * 1.35;
/** Milliseconds for the parts that load on their own (what stands on a tower, wall posts). */
const SETTLE_MS = 150;

const RIPE_FIELD: FieldState = { phase: 'growing', plotsDone: 0, ripeAt: 0, sownAt: 0 };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Every model the renderers ask for is in memory (they start loading when imported). */
const modelsLoaded = new Promise<void>((resolve, reject) => {
  THREE.DefaultLoadingManager.onLoad = resolve;
  THREE.DefaultLoadingManager.onError = (url) => reject(new Error(`Could not load ${url}`));
});

/** Puts the unit an icon shows on the stage, or clears it. */
function showUnit(id: IconId) {
  renderedUnitList.length = 0;
  const [kind, name] = id.split('/');
  if (kind !== 'units') return;
  renderedUnitList.push({
    id: 0,
    type: name as UnitKind,
    x: 0,
    y: 0,
    lift: 0,
    z: 0,
    heading: 0.15,
    activity: 'idle',
    work: 'build',
    profession: null,
    inside: false,
    carrying: null,
    ownerId: LOCAL_PLAYER,
    attackElapsed: null,
    deathElapsed: null,
    asleep: false,
  });
}

function contextOf(size: number) {
  const context = Object.assign(document.createElement('canvas'), {
    width: size,
    height: size,
  }).getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2D canvas');
  context.imageSmoothingQuality = 'high';
  return context;
}

const post = (path: string, body: string) => fetch(`/icons/${path}`, { method: 'POST', body });

/** The subject on the stage as a PNG data URL, filling the picture. */
function takePicture({ gl, scene }: RootState, copy: CanvasRenderingContext2D): string {
  const camera = new THREE.OrthographicCamera();
  camera.position.copy(VIEW_FROM).multiplyScalar(80);
  camera.lookAt(0, 0, 0);
  let view = FULL_VIEW(REACH);
  const draw = () => {
    Object.assign(camera, view, { near: 1, far: 160 });
    camera.updateProjectionMatrix();
    gl.render(scene, camera);
    copy.clearRect(0, 0, DRAW_SIZE, DRAW_SIZE);
    copy.drawImage(gl.domElement, 0, 0);
  };
  draw();
  for (let pass = 0; pass < FIT_PASSES; pass++) {
    const { data } = copy.getImageData(0, 0, DRAW_SIZE, DRAW_SIZE);
    const bounds = pictureBounds(data, DRAW_SIZE);
    if (!bounds) throw new Error('Nothing was drawn');
    view = fitView(view, bounds, DRAW_SIZE);
    draw();
  }
  const icon = contextOf(ICON_SIZE);
  icon.drawImage(copy.canvas, 0, 0, ICON_SIZE, ICON_SIZE);
  return icon.canvas.toDataURL('image/png');
}

async function renderIcons() {
  extend(THREE as unknown as Parameters<typeof extend>[0]);
  // A field is drawn by its state: ripe.
  useGameStore.setState(({ state }) => ({
    state: { ...state, fields: { ...state.fields, [ICON_BUILDING_ID]: RIPE_FIELD } },
  }));
  const root = createRoot(document.createElement('canvas'));
  await root.configure({
    frameloop: 'never',
    shadows: 'percentage',
    dpr: 1,
    size: { width: DRAW_SIZE, height: DRAW_SIZE, top: 0, left: 0 },
    gl: { alpha: true, antialias: true, preserveDrawingBuffer: true },
  });
  const show = (id: IconId | null) =>
    new Promise<void>((resolve) => {
      store = root.render(createElement(IconStage, { id, onReady: resolve }));
    });
  let store: ReturnType<typeof root.render> | undefined;
  await show(null);
  await modelsLoaded;
  if (!store) throw new Error('No scene');
  const { getState } = store;
  getState().gl.toneMappingExposure = EXPOSURE;
  const copy = contextOf(DRAW_SIZE);
  for (const id of ICON_IDS) {
    showUnit(id);
    await show(id);
    await wait(SETTLE_MS);
    // Runs the renderers' frame callbacks, which place the units.
    getState().advance(0);
    let picture: string;
    try {
      picture = takePicture(getState(), copy);
    } catch (error) {
      throw new Error(`${id}: ${String(error)}`, { cause: error });
    }
    await post(id, picture);
  }
}

renderIcons().then(
  () => post('done', ''),
  (error: unknown) => post('failed', String(error)),
);
