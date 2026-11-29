import type { SoundFileId } from './files.js';

/**
 * What units say when ordered to move or attack: one is picked at random each time,
 * never the same twice in a row, and they are throttled (`SOUNDS.unitOrder`).
 *
 * To add a line:
 * 1. put the file (WAV, OGG or M4A) in `apps/client/public/assets/audio/voice/`;
 * 2. add it to the manifest in `files.ts` with its source page, author and license
 *    (CC0 from freesound.org: use `freesound(...)`);
 * 3. add its path here.
 * `check` fails if a shipped file is missing from either list.
 */
export const ORDER_VOICE_LINES: readonly SoundFileId[] = ['voice/ack_it_shall_be_done.wav'];
