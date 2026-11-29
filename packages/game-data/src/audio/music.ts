import type { SoundFileId } from './files.js';

/**
 * The music: which files play and how (S.6). Tracks are streamed one at a time, never
 * loaded with the other sounds, so they aren't in `SOUNDS`.
 */
export const MUSIC = {
  /** Shuffled: each plays once before any comes again, and none twice in a row. */
  calm: ['music/kings_feast.m4a', 'music/bards_tale.m4a', 'music/harvest_season.m4a'],
  /**
   * Tense tracks for big fights, looped while the fight lasts. None yet, so the music
   * stays calm: adding a file here (and to the manifest) is all it takes.
   */
  battle: [],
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
   * When a fight is big enough for battle music, counted in hits dealt or taken by the
   * player that the player knows of. First guesses, to be tuned with a battle track.
   */
  fight: {
    /** This many hits within the window are heavy fighting... */
    heavyHits: 40,
    windowMs: 6000,
    /** ...which starts the battle music when it lasts this long. */
    startAfterMs: 3000,
    /** The calm music returns this long after the last hit. */
    endAfterMs: 20_000,
    /** From one to the other. */
    crossfadeSeconds: 3,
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
  fight: {
    heavyHits: number;
    windowMs: number;
    startAfterMs: number;
    endAfterMs: number;
    crossfadeSeconds: number;
  };
}
