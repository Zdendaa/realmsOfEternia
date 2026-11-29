import type { SoundCategory } from '@roe/game-data';

/** How many sounds of one category may play at once (ambient and music: loops). */
export const CATEGORY_LIMITS: Readonly<Record<SoundCategory, number>> = {
  ui: 4,
  combat: 5,
  work: 6,
  world: 6,
  // One speaker at a time.
  voice: 1,
  alerts: 2,
  ambient: 3,
  music: 1,
};

/** At most this many sounds at once, over all categories. */
export const GLOBAL_VOICE_LIMIT = 32;

/** The interface and alerts never lose their voice to any other category. */
export const PROTECTED_CATEGORIES: ReadonlySet<SoundCategory> = new Set(['ui', 'alerts']);
