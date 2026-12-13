import { SOUNDS, type SoundDefinition, type SoundId } from '@roe/game-data';
import type { Vec2 } from '@roe/shared';
import { place, SPATIAL_RULES, type Ear } from './spatial';

/** Sounds this close together (world units) count as the same spot. */
export const SPOT_SIZE = 6;
/** Merged sounds get this much louder per doubling, up to the cap. */
export const MERGE_DB_PER_DOUBLING = 2;
export const MERGE_DB_CAP = 6;

export interface Wanted {
  sound: SoundId;
  at: Vec2 | null;
  /** Seconds from now, when the sound has its own moment (work strokes). */
  delay?: number;
}

export interface Planned {
  sound: SoundId;
  /** How loud by place (and merging), on top of the sound's own volume. */
  gain: number;
  pan: number;
  /** The spot, for cooldowns; absent for sounds without a place. */
  place?: string;
  delay?: number;
}

const spotOf = ({ x, z }: Vec2) => `${Math.floor(x / SPOT_SIZE)},${Math.floor(z / SPOT_SIZE)}`;

/**
 * One tick's wishes turned into what to ask the engine for: what is out of earshot is
 * dropped, the same sound in the same spot becomes one, a little louder, and the most
 * important come first (they get the voices).
 */
export function planTick(wanted: readonly Wanted[], ear: Ear): Planned[] {
  const merged = new Map<string, Planned & { count: number; rank: number }>();
  for (const { sound, at, delay } of wanted) {
    const definition: SoundDefinition = SOUNDS[sound];
    const heard = at ? place(ear, at) : { gain: 1, pan: 0 };
    if (!heard || heard.gain * definition.volume < SPATIAL_RULES.minGain) continue;
    const spot = at ? spotOf(at) : undefined;
    const key = `${sound}@${spot ?? ''}`;
    const existing = merged.get(key);
    if (existing) {
      existing.count++;
      // The nearest of them decides how loud and where.
      if (heard.gain > existing.gain) {
        existing.gain = heard.gain;
        existing.pan = heard.pan;
      }
      continue;
    }
    merged.set(key, {
      sound,
      gain: heard.gain,
      pan: heard.pan,
      ...(spot === undefined ? {} : { place: spot }),
      ...(delay === undefined ? {} : { delay }),
      count: 1,
      rank: 0,
    });
  }
  const planned = [...merged.values()];
  for (const p of planned) {
    const definition: SoundDefinition = SOUNDS[p.sound];
    const cap = definition.mergeDbCap ?? MERGE_DB_CAP;
    const boost = Math.min(cap, MERGE_DB_PER_DOUBLING * Math.log2(p.count));
    p.gain *= 10 ** (boost / 20);
    p.rank = SOUNDS[p.sound].priority * SOUNDS[p.sound].volume * p.gain;
  }
  return planned.sort((a, b) => b.rank - a.rank).map(({ count: _, rank: __, ...rest }) => rest);
}
