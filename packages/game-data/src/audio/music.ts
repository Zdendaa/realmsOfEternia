import type { SoundFileId } from './files.js';

/**
 * The music: which files play and how (S.6). Tracks are streamed one at a time, never
 * loaded with the other sounds, so they aren't in `SOUNDS`.
 */
export const MUSIC = {
  /** Shuffled: each plays once before any comes again, and none twice in a row. */
  calm: ['music/kings_feast.m4a', 'music/bards_tale.m4a', 'music/harvest_season.m4a'],
  /**
   * Tense tracks for fights, looped while the fight lasts (with none, the music
   * stays calm).
   */
  battle: ['music/battle.m4a'],
  /** 0–1, under the Music slider. */
  volume: 0.5,
  /** Silence before the first track of a match, in seconds. */
  startDelaySeconds: 2,
  /** Silence between two tracks: somewhere between these. */
  gapSeconds: { min: 5, max: 12 },
  fadeInSeconds: 3,
  /** Starts this long before a track ends. */
  fadeOutSeconds: 5,
  /**
   * Battle music comes with the player's own fighting, as soon as hits make a fight
   * (`COMBAT_PRESENTATION.start`).
   */
  fight: {
    /** The calm music returns this long after the last hit. */
    endAfterMs: 12_000,
    /** Into the battle music quickly, back to the calm more gently. */
    crossfadeInSeconds: 1.5,
    crossfadeOutSeconds: 4,
  },
} as const satisfies MusicDefinition;

export interface MusicDefinition {
  calm: readonly [SoundFileId, ...SoundFileId[]];
  battle: readonly SoundFileId[];
  volume: number;
  startDelaySeconds: number;
  gapSeconds: { min: number; max: number };
  fadeInSeconds: number;
  fadeOutSeconds: number;
  fight: { endAfterMs: number; crossfadeInSeconds: number; crossfadeOutSeconds: number };
}
