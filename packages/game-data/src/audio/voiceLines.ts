import type { SoundFileId } from './files.js';

/**
 * What units say. Of a list, one line is picked at random each time, never the same
 * twice in a row; how often is set on the sound (`SOUNDS`: `unitOrder`, `unitGreeting`,
 * `workDone`). All are phrases of kurt's “voice test”. The comments are the owner's
 * transcriptions (they may be slightly off; some lines have none).
 *
 * To add a line:
 * 1. put the file (WAV, OGG or M4A) in `apps/client/public/assets/audio/voice/`;
 * 2. add it to the manifest in `files.ts` with its source page, author and license
 *    (CC0 from freesound.org: use `freesound(...)`; CC BY needs `title` and `credit`);
 * 3. add its path to a list here.
 * `check` fails if a shipped file is missing from the manifest or from every sound.
 */

/** The answer to a move or attack order. */
export const ORDER_VOICE_LINES: readonly SoundFileId[] = [
  'voice/kurt_v09.m4a', // “Yes”
  'voice/kurt_v10.m4a',
  'voice/kurt_v11.m4a', // “Yes sir”
  'voice/kurt_v12.m4a', // “Yes master”
  'voice/kurt_v13.m4a', // “Yes my lord”
  'voice/kurt_v14.m4a',
  'voice/kurt_v15.m4a', // “At your command my lord”
  'voice/kurt_v16.m4a',
  'voice/kurt_v17.m4a', // “At your command”
  'voice/kurt_v35.m4a', // “I follow your orders”
];

/** Said when units are selected. */
export const SELECT_VOICE_LINES: readonly SoundFileId[] = [
  'voice/kurt_v01.m4a', // “Hello”
  'voice/kurt_v02.m4a', // “Greeting”
  'voice/kurt_v03.m4a', // “Welcome”
  'voice/kurt_v04.m4a', // “How are you”
  'voice/kurt_v07.m4a', // “Good evening”
  'voice/kurt_v18.m4a', // “Ready”
  'voice/kurt_v19.m4a', // “I stand ready”
  'voice/kurt_v20.m4a', // “I stand prepared”
  'voice/kurt_v21.m4a', // “Your orders”
  'voice/kurt_v22.m4a', // “Your command”
  'voice/kurt_v24.m4a', // “I wait your orders”
  'voice/kurt_v25.m4a', // “I wait your command”
];

/** Work finished. Not played yet: nothing triggers `workDone` so far. */
export const WORK_DONE_VOICE_LINES: readonly SoundFileId[] = [
  'voice/kurt_v26.m4a',
  'voice/kurt_v27.m4a',
  'voice/kurt_v28.m4a',
  'voice/kurt_v29.m4a',
  'voice/kurt_v30.m4a',
  'voice/kurt_v31.m4a',
  'voice/kurt_v32.m4a',
  'voice/kurt_v33.m4a',
  'voice/kurt_v34.m4a',
  'voice/kurt_v38.m4a',
  'voice/kurt_v39.m4a',
  'voice/kurt_v40.m4a',
  'voice/kurt_v41.m4a',
];
