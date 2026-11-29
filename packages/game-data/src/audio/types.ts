/** Licenses a shipped audio file may have. CC-BY only for music (it needs a credit line). */
export const SOUND_LICENSES = ['CC0-1.0', 'CC-BY-3.0', 'CC-BY-4.0'] as const;
export type SoundLicense = (typeof SOUND_LICENSES)[number];

/** Where one shipped audio file came from. */
export interface SoundFile {
  /** The pack or collection. */
  source: string;
  /** The page it was downloaded from. */
  url: string;
  author: string;
  license: SoundLicense;
  /** The credit line to show; required for CC-BY. */
  credit?: string;
  /** Its name in the download. */
  original: string;
  /** What was changed in the file, or 'none'. */
  edits: string;
  /** Applied when playing, to even out loudness between files. */
  gainDb: number;
}

/** What a sound is for: decides its volume slider and how many may play at once. */
export const SOUND_CATEGORIES = [
  'ui',
  'combat',
  'work',
  'world',
  'voice',
  'alerts',
  'ambient',
  'music',
] as const;
export type SoundCategory = (typeof SOUND_CATEGORIES)[number];

/** One sound the game can play. `Files` is the set of manifest paths. */
export interface SoundDefinition<Files extends string = string> {
  category: SoundCategory;
  /**
   * Usually one: one good sound per action. With several, one is picked each time,
   * never the same twice in a row.
   */
  files: readonly [Files, ...Files[]];
  /** 0–1, how loud this sound is meant to be among the others. */
  volume: number;
  /** 0–100: which sound wins when a voice limit is full. */
  priority: number;
  /** The same sound isn't started again sooner than this. */
  cooldownMs: number;
  /** At most this many of this sound at once. */
  maxInstances: number;
  /**
   * At least this long between two starts of it, wherever they are: keeps a big fight
   * from turning into a rattle (`cooldownMs` counts per spot).
   */
  gapMs?: number;
  /**
   * One play made of several strikes of the same file (a bell rung three times, a
   * rising fanfare): when each starts, in seconds, and at what pitch (playback rate).
   */
  pattern?: readonly { at: number; rate: number }[];
}
