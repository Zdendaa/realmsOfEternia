import type { SoundCategory, SoundDefinition } from '@roe/game-data';
import { CATEGORY_LIMITS, GLOBAL_VOICE_LIMIT, PROTECTED_CATEGORIES } from './limits';

/** A sound that is playing now, as far as choosing is concerned. */
export interface PlayingVoice {
  id: number;
  sound: string;
  category: SoundCategory;
  priority: number;
  /** How loud it plays (linear). */
  gain: number;
}

export interface SoundRequest {
  sound: string;
  definition: SoundDefinition;
  gain: number;
  /** Where it plays, for cooldowns per spot; sounds without a place leave it out. */
  place?: string;
}

export type Decision =
  { play: true; steal: number | null } | { play: false; reason: 'cooldown' | 'limit' };

/** Which sound wins when voices run out: the more important and the louder. */
const rank = (priority: number, gain: number) => priority * gain;

export const cooldownKey = (request: Pick<SoundRequest, 'sound' | 'place'>) =>
  request.place === undefined ? request.sound : `${request.sound}@${request.place}`;

/** Where a sound's last start anywhere is kept, for its `gapMs`. */
export const anywhereKey = (sound: string) => `anywhere:${sound}`;

/** The lowest ranked of `voices` (the oldest on a tie: they are in starting order). */
function weakest(voices: readonly PlayingVoice[]): PlayingVoice | undefined {
  let found: PlayingVoice | undefined;
  for (const voice of voices) {
    if (!found || rank(voice.priority, voice.gain) < rank(found.priority, found.gain)) {
      found = voice;
    }
  }
  return found;
}

/**
 * Whether a requested sound plays, and which playing voice it replaces. In order: its
 * cooldown here and its gap from the last one anywhere, then the narrowest full limit (this sound's, its category's, the global
 * one). A full limit is only broken into by a sound ranked above the weakest voice in
 * it, except that a sound that `restarts` always replaces itself. `lastStarted` holds when each cooldown key last started.
 */
export function selectSound(
  request: SoundRequest,
  now: number,
  playing: readonly PlayingVoice[],
  lastStarted: ReadonlyMap<string, number>,
): Decision {
  const { definition, sound } = request;
  const { category } = definition;
  const last = lastStarted.get(cooldownKey(request));
  if (last !== undefined && now - last < definition.cooldownMs) {
    return { play: false, reason: 'cooldown' };
  }
  const anywhere = lastStarted.get(anywhereKey(sound));
  if (anywhere !== undefined && now - anywhere < (definition.gapMs ?? 0)) {
    return { play: false, reason: 'cooldown' };
  }

  const sameSound = playing.filter((v) => v.sound === sound);
  const sameCategory = playing.filter((v) => v.category === category);
  let rivals: readonly PlayingVoice[] | null = null;
  // Replacing a voice of the narrowest full limit also makes room in the wider ones.
  if (sameSound.length >= definition.maxInstances) rivals = sameSound;
  else if (sameCategory.length >= CATEGORY_LIMITS[category]) rivals = sameCategory;
  else if (playing.length >= GLOBAL_VOICE_LIMIT) {
    const others = playing.filter((v) => !PROTECTED_CATEGORIES.has(v.category));
    if (PROTECTED_CATEGORIES.has(category)) {
      // A protected sound takes any unprotected voice, however it ranks.
      const victim = weakest(others);
      return victim ? { play: true, steal: victim.id } : { play: false, reason: 'limit' };
    }
    rivals = others;
  }
  if (!rivals) return { play: true, steal: null };

  const victim = weakest(rivals);
  if (victim && definition.restarts && rivals === sameSound) {
    return { play: true, steal: victim.id };
  }
  if (!victim || rank(definition.priority, request.gain) <= rank(victim.priority, victim.gain)) {
    return { play: false, reason: 'limit' };
  }
  return { play: true, steal: victim.id };
}
