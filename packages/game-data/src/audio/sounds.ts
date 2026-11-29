import type { SoundFileId } from './files.js';
import type { SoundDefinition } from './types.js';

/** Where the audio files are served from, under the client's base URL. */
export const SOUND_ROOT = 'assets/audio';

/** What the game plays. So far the interface sounds (sound phase, S.1). */
export const SOUNDS = {
  uiClick: {
    category: 'ui',
    files: ['ui/click_1.ogg', 'ui/click_2.ogg', 'ui/click_3.ogg'],
    volume: 0.6,
    priority: 40,
    cooldownMs: 40,
    maxInstances: 2,
  },
  uiHover: {
    category: 'ui',
    files: ['ui/hover_1.ogg', 'ui/hover_2.ogg', 'ui/hover_3.ogg'],
    volume: 0.18,
    priority: 10,
    cooldownMs: 90,
    maxInstances: 1,
  },
  uiOpen: {
    category: 'ui',
    files: ['ui/open_1.ogg'],
    volume: 0.5,
    priority: 40,
    cooldownMs: 100,
    maxInstances: 1,
  },
  uiClose: {
    category: 'ui',
    files: ['ui/close_1.ogg'],
    volume: 0.5,
    priority: 40,
    cooldownMs: 100,
    maxInstances: 1,
  },
  /** An order or a placement the rules refuse. */
  uiError: {
    category: 'ui',
    files: ['ui/error_1.ogg', 'ui/error_2.ogg'],
    volume: 0.6,
    priority: 60,
    cooldownMs: 250,
    maxInstances: 1,
  },
  uiNoResources: {
    category: 'ui',
    files: ['ui/no_resources_1.ogg', 'ui/no_resources_2.ogg'],
    volume: 0.6,
    priority: 60,
    cooldownMs: 400,
    maxInstances: 1,
  },
  placeBuilding: {
    category: 'ui',
    files: ['ui/place_1.ogg', 'ui/place_2.ogg', 'ui/place_3.ogg'],
    volume: 0.8,
    priority: 70,
    cooldownMs: 80,
    maxInstances: 2,
  },
  /** Something queued or ordered at a building: training, research, an upgrade. */
  queueUnit: {
    category: 'ui',
    files: ['ui/queue_1.ogg'],
    volume: 0.45,
    priority: 55,
    cooldownMs: 80,
    maxInstances: 2,
  },
  cancel: {
    category: 'ui',
    files: ['ui/cancel_1.ogg'],
    volume: 0.55,
    priority: 55,
    cooldownMs: 80,
    maxInstances: 2,
  },
} as const satisfies Record<string, SoundDefinition<SoundFileId>>;

export type SoundId = keyof typeof SOUNDS;
