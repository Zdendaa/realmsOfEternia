import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('starts in Low quality where the main pointer is a finger', async () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
  vi.resetModules();
  const { DEFAULT_SETTINGS, drawsShadows, sanitizeSettings } = await import('./settingsStore');
  expect(DEFAULT_SETTINGS.lowQuality).toBe(true);
  expect(drawsShadows(DEFAULT_SETTINGS)).toBe(false);
  // A player who switched it off keeps it off.
  expect(sanitizeSettings({ lowQuality: false }).lowQuality).toBe(false);
});
