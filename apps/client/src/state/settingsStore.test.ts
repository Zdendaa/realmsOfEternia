import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings } from './settingsStore';

it('keeps what was stored and falls back to the defaults for the rest', () => {
  expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  expect(sanitizeSettings({ shadows: false, edgeScroll: 'no', revealMap: true })).toEqual({
    ...DEFAULT_SETTINGS,
    shadows: false,
  });
});
