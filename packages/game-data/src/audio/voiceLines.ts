import type { FactionId } from '../factions/factions.js';
import type { UnitKind } from '../units/definitions.js';
import type { SoundFileId } from './files.js';
import type { SoundId } from './sounds.js';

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

/**
 * The Orcs' own voices (Tim Rockk's "orc voice" and the creature growls of "80 CC0 creture SFX #2", all CC0):
 * grunts, growls and spoken lines. They never fall back to the Humans' lines.
 */
export const ORC_ORDER_VOICE_LINES: readonly SoundFileId[] = [
  'voice/orc_grunt_b.m4a',
  'voice/orc_fight.m4a',
  'voice/orc_say_keep_charging.m4a', // “Keep charging”
  'voice/orc_say_die_human_scum.m4a', // “Die, human scum”
  'voice/orc_say_leave_no_human.m4a', // “Leave no human alive”
  'voice/orc_say_leave_no_survivors.m4a', // “Leave no survivors”
];

export const ORC_SELECT_VOICE_LINES: readonly SoundFileId[] = [
  'voice/orc_growl.m4a',
  'voice/orc_grunt_a.m4a',
  'voice/orc_brute.m4a',
  'voice/orc_say_is_that_all.m4a', // “Is that all you have?”
  'voice/orc_say_expected_better.m4a', // “I expected better”
  'voice/orc_say_battle_begun.m4a', // “The battle has just begun”
];

/** Which sounds a faction's units answer with (`SOUNDS`). */
export const FACTION_VOICES = {
  human: { greeting: 'unitGreeting', order: 'unitOrder' },
  orc: { greeting: 'orcUnitGreeting', order: 'orcUnitOrder' },
} as const satisfies Record<FactionId, { greeting: string; order: string }>;

/** The Wyvern's screech: its answer to being selected or ordered. */
export const WYVERN_VOICE_LINES: readonly SoundFileId[] = ['voice/wyvern_screech.m4a'];

/** Units that answer with a voice of their own, whatever their faction's lines are. */
export const UNIT_VOICES: Readonly<
  Partial<Record<UnitKind, { greeting: SoundId; order: SoundId }>>
> = {
  wyvern: { greeting: 'wyvernScreech', order: 'wyvernScreech' },
};
