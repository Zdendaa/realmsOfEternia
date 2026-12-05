import { create } from 'zustand';

/**
 * Development: rendering features the dev panel can switch off to measure what each costs
 * (with the `?perf=1` frame counter). All on by default; not saved.
 */
export interface ProfilerSwitches {
  /** Own units' x-ray silhouettes (P.5), with the stencil buffer of the fog pass's target. */
  silhouettes: boolean;
  grass: boolean;
  flowers: boolean;
  water: boolean;
  /** Up to 2 pixels per CSS pixel on high-DPI screens; off: 1. */
  highDpi: boolean;
}

export type ProfilerSwitch = keyof ProfilerSwitches;

interface ProfilerState extends ProfilerSwitches {
  toggle: (name: ProfilerSwitch) => void;
}

export const useProfilerStore = create<ProfilerState>()((set) => ({
  silhouettes: true,
  grass: true,
  flowers: true,
  water: true,
  highDpi: true,
  toggle: (name) => set((s) => ({ [name]: !s[name] })),
}));
