import { describe, expect, it } from 'vitest';
import { DEFAULT_AUDIO, sanitizeAudio } from './audioSettings';
import { safeStorage } from './safeStorage';

describe('sanitizeAudio', () => {
  it('falls back to the defaults for anything missing or broken', () => {
    expect(sanitizeAudio(undefined)).toEqual(DEFAULT_AUDIO);
    expect(sanitizeAudio('nonsense')).toEqual(DEFAULT_AUDIO);
    expect(sanitizeAudio({ volumes: { master: 'loud', ui: Number.NaN }, muted: 'yes' })).toEqual(
      DEFAULT_AUDIO,
    );
  });

  it('keeps good values and clamps volumes', () => {
    const result = sanitizeAudio({
      volumes: { master: 2, music: -1, ui: 0.25, extra: 1 },
      muted: true,
      muteWhenHidden: false,
    });
    expect(result.volumes).toEqual({ ...DEFAULT_AUDIO.volumes, master: 1, music: 0, ui: 0.25 });
    expect(result.muted).toBe(true);
    expect(result.muteWhenHidden).toBe(false);
  });
});

describe('safeStorage', () => {
  it('never throws when storage is blocked', () => {
    const storage = safeStorage(() => {
      throw new Error('SecurityError');
    });
    expect(storage.getItem('a')).toBeNull();
    expect(() => storage.setItem('a', '1')).not.toThrow();
    expect(() => storage.removeItem('a')).not.toThrow();
  });
});
