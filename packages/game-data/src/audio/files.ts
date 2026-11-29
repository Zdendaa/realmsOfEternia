import type { SoundFile } from './types.js';

/** A file from a Kenney pack (CC0), shipped unchanged. */
const kenney = (slug: string, pack: string, original: string, gainDb: number): SoundFile => ({
  source: `Kenney – ${pack}`,
  url: `https://kenney.nl/assets/${slug}`,
  author: 'Kenney',
  license: 'CC0-1.0',
  original,
  edits: 'none',
  gainDb,
});

/**
 * The manifest: every audio file the game ships (paths under `SOUND_ROOT`), where it
 * came from and under which license. A test fails when a shipped file is missing here.
 * Files aren't edited: `gainDb` evens out their loudness (aiming at −20 dB RMS with
 * peaks no higher than −1 dBFS).
 */
export const SOUND_FILES = {
  'ui/click_1.ogg': kenney('ui-audio', 'UI Audio', 'click2.ogg', -3.2),
  'ui/click_2.ogg': kenney('ui-audio', 'UI Audio', 'click4.ogg', -1.5),
  'ui/click_3.ogg': kenney('ui-audio', 'UI Audio', 'click5.ogg', -0.8),
  'ui/hover_1.ogg': kenney('ui-audio', 'UI Audio', 'rollover2.ogg', 0.7),
  'ui/hover_2.ogg': kenney('ui-audio', 'UI Audio', 'rollover4.ogg', 0.4),
  'ui/hover_3.ogg': kenney('ui-audio', 'UI Audio', 'rollover5.ogg', 0.3),
  'ui/open_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'open_001.ogg', -4.5),
  'ui/close_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'close_001.ogg', -4.6),
  'ui/error_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'error_001.ogg', -1.8),
  'ui/error_2.ogg': kenney('interface-sounds', 'Interface Sounds', 'error_002.ogg', -2.4),
  'ui/no_resources_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'error_005.ogg', -1.3),
  'ui/no_resources_2.ogg': kenney('interface-sounds', 'Interface Sounds', 'error_006.ogg', -2),
  'ui/place_1.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactPlank_medium_001.ogg', 0),
  'ui/place_2.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactPlank_medium_002.ogg', 0),
  'ui/place_3.ogg': kenney('impact-sounds', 'Impact Sounds', 'impactPlank_medium_003.ogg', 0),
  'ui/queue_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'confirmation_001.ogg', -8.7),
  'ui/cancel_1.ogg': kenney('interface-sounds', 'Interface Sounds', 'back_001.ogg', 0),
} as const satisfies Record<string, SoundFile>;

export type SoundFileId = keyof typeof SOUND_FILES;
