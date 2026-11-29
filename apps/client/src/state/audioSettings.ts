import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

/** The volume sliders, in the order they show. `effects` covers combat, work and world. */
export const VOLUME_CHANNELS = [
  'master',
  'music',
  'effects',
  'ambient',
  'voice',
  'alerts',
  'ui',
] as const;
export type VolumeChannel = (typeof VOLUME_CHANNELS)[number];

export interface AudioPreferences {
  /** Slider positions, 0–1. */
  volumes: Record<VolumeChannel, number>;
  muted: boolean;
  muteWhenHidden: boolean;
}

export const DEFAULT_AUDIO: AudioPreferences = {
  volumes: {
    master: 0.8,
    music: 0.5,
    effects: 0.8,
    ambient: 0.6,
    voice: 0.8,
    alerts: 0.9,
    ui: 0.7,
  },
  muted: false,
  muteWhenHidden: true,
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** What was saved, with anything missing or broken replaced by the default. */
export function sanitizeAudio(saved: unknown): AudioPreferences {
  const data = (typeof saved === 'object' && saved ? saved : {}) as Partial<
    Record<keyof AudioPreferences, unknown>
  >;
  const stored = (typeof data.volumes === 'object' && data.volumes ? data.volumes : {}) as Record<
    string,
    unknown
  >;
  const volumes = { ...DEFAULT_AUDIO.volumes };
  for (const channel of VOLUME_CHANNELS) {
    const value = stored[channel];
    if (typeof value === 'number' && Number.isFinite(value)) volumes[channel] = clamp(value);
  }
  const flag = (value: unknown, fallback: boolean) =>
    typeof value === 'boolean' ? value : fallback;
  return {
    volumes,
    muted: flag(data.muted, DEFAULT_AUDIO.muted),
    muteWhenHidden: flag(data.muteWhenHidden, DEFAULT_AUDIO.muteWhenHidden),
  };
}

/**
 * Browser storage that never throws: it can be blocked, full or missing (a private
 * window, cleared site data), and then the settings just aren't kept.
 */
export function safeStorage(storage: () => StateStorage): StateStorage {
  const attempt = <T>(run: () => T, fallback: T): T => {
    try {
      return run();
    } catch {
      return fallback;
    }
  };
  return {
    getItem: (name) => attempt(() => storage().getItem(name), null),
    setItem: (name, value) => attempt(() => void storage().setItem(name, value), undefined),
    removeItem: (name) => attempt(() => void storage().removeItem(name), undefined),
  };
}

interface AudioSettingsState extends AudioPreferences {
  setVolume: (channel: VolumeChannel, value: number) => void;
  toggleMuted: () => void;
  toggleMuteWhenHidden: () => void;
}

/** The player's sound settings, kept between visits. Client-only. */
export const useAudioSettings = create<AudioSettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_AUDIO,
      setVolume: (channel, value) =>
        set((s) => ({ volumes: { ...s.volumes, [channel]: clamp(value) } })),
      toggleMuted: () => set((s) => ({ muted: !s.muted })),
      toggleMuteWhenHidden: () => set((s) => ({ muteWhenHidden: !s.muteWhenHidden })),
    }),
    {
      name: 'roe.audio.v1',
      storage: createJSONStorage(() => safeStorage(() => window.localStorage)),
      merge: (saved, current) => ({ ...current, ...sanitizeAudio(saved) }),
    },
  ),
);
