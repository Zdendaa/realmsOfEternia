import { SOUNDS } from '@roe/game-data';
import type { SoundCategory, SoundDefinition } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { CATEGORY_LIMITS, GLOBAL_VOICE_LIMIT } from './limits';
import { anywhereKey, cooldownKey, selectSound, type PlayingVoice } from './select';

const definition = (over: Partial<SoundDefinition> = {}): SoundDefinition => ({
  category: 'combat',
  files: ['a.ogg'],
  volume: 1,
  priority: 50,
  cooldownMs: 100,
  maxInstances: 20,
  ...over,
});

const voices = (
  count: number,
  category: SoundCategory,
  over: Partial<PlayingVoice> = {},
  from = 1,
): PlayingVoice[] =>
  Array.from({ length: count }, (_, i) => ({
    id: from + i,
    sound: `${category}-other`,
    category,
    priority: 50,
    gain: 1,
    ...over,
  }));

const ask = (def: SoundDefinition, playing: PlayingVoice[], gain = 1) =>
  selectSound({ sound: 'hit', definition: def, gain }, 1000, playing, new Map());

describe('selectSound', () => {
  it('plays when nothing is in the way', () => {
    expect(ask(definition(), [])).toEqual({ play: true, steal: null });
  });

  it('holds a sound back during its cooldown, per place', () => {
    const request = { sound: 'hit', definition: definition(), gain: 1, place: 'a' };
    const last = new Map([[cooldownKey(request), 950]]);
    expect(selectSound(request, 1000, [], last)).toEqual({ play: false, reason: 'cooldown' });
    expect(selectSound(request, 1050, [], last)).toEqual({ play: true, steal: null });
    expect(selectSound({ ...request, place: 'b' }, 1000, [], last).play).toBe(true);
  });

  it('keeps a sound’s starts apart wherever they are, when it asks for a gap', () => {
    const def = definition({ gapMs: 200 });
    const last = new Map([[anywhereKey('hit'), 900]]);
    const request = { sound: 'hit', definition: def, gain: 1, place: 'far' };
    expect(selectSound(request, 1000, [], last)).toEqual({ play: false, reason: 'cooldown' });
    expect(selectSound(request, 1100, [], last).play).toBe(true);
  });

  it('replaces its own weakest voice at its instance limit, only when ranked above it', () => {
    const def = definition({ maxInstances: 2 });
    const playing = [
      ...voices(1, 'combat', { sound: 'hit', gain: 0.9 }),
      ...voices(1, 'combat', { sound: 'hit', gain: 0.3 }, 2),
      // Weaker still, but another sound: it doesn't count against this limit.
      ...voices(1, 'combat', { gain: 0.1 }, 3),
    ];
    expect(ask(def, playing, 0.5)).toEqual({ play: true, steal: 2 });
    expect(ask(def, playing, 0.3)).toEqual({ play: false, reason: 'limit' });
  });

  it('keeps each category to its limit', () => {
    const full = voices(CATEGORY_LIMITS.combat, 'combat');
    expect(ask(definition(), full)).toEqual({ play: false, reason: 'limit' });
    expect(ask(definition({ priority: 80 }), full)).toEqual({ play: true, steal: 1 });
    expect(ask(definition({ category: 'work' }), full)).toEqual({ play: true, steal: null });
  });

  it('never gives the interface or an alert away at the global limit', () => {
    const playing = [
      ...voices(2, 'alerts', { priority: 1 }),
      ...voices(GLOBAL_VOICE_LIMIT - 2, 'world', { priority: 90 }, 10),
    ];
    // An unprotected sound only competes with unprotected voices.
    expect(ask(definition({ priority: 80 }), playing)).toEqual({ play: false, reason: 'limit' });
    expect(ask(definition({ priority: 95 }), playing)).toEqual({ play: true, steal: 10 });
    // A protected one takes an unprotected voice even when ranked below it.
    expect(ask(definition({ category: 'ui', priority: 5 }), playing)).toEqual({
      play: true,
      steal: 10,
    });
    const allProtected = voices(GLOBAL_VOICE_LIMIT, 'alerts');
    expect(ask(definition({ category: 'ui' }), allProtected).play).toBe(false);
  });
});

describe('voices', () => {
  const playing = (sound: 'unitGreeting' | 'unitOrder'): PlayingVoice => ({
    id: 1,
    sound,
    category: 'voice',
    priority: SOUNDS[sound].priority,
    gain: SOUNDS[sound].volume,
  });
  const ask = (sound: 'unitGreeting' | 'unitOrder' | 'workDone', now: PlayingVoice) =>
    selectSound(
      { sound, definition: SOUNDS[sound], gain: SOUNDS[sound].volume },
      10_000,
      [now],
      new Map(),
    );

  it('speak one at a time: an order cuts a greeting short, not the reverse', () => {
    expect(ask('unitOrder', playing('unitGreeting'))).toEqual({ play: true, steal: 1 });
    expect(ask('unitGreeting', playing('unitOrder'))).toEqual({ play: false, reason: 'limit' });
    expect(ask('workDone', playing('unitGreeting'))).toEqual({ play: false, reason: 'limit' });
  });

  it('let the next order cut the last answer short, but not a greeting another', () => {
    expect(ask('unitOrder', playing('unitOrder'))).toEqual({ play: true, steal: 1 });
    expect(ask('unitGreeting', playing('unitGreeting'))).toEqual({ play: false, reason: 'limit' });
  });
});
