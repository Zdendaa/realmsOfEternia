import type { DecorationKind } from '@roe/shared';
import type { SoundId } from './sounds.js';

/** Frames per second of the baked character animations. */
export const WORK_FRAME_RATE = 30;

/** The kinds of work whose animation has a blow to be heard (sowing has none). */
export type StrokeWork = 'build' | 'chop' | 'mine' | 'reap';

export interface WorkStroke {
  /** Null: silent for now (no file sounds right). */
  sound: SoundId | null;
  /** Frames of one loop of the work's animation clip. */
  loopFrames: number;
  /** The frames on which the tool strikes, measured from the tool's path in the clip. */
  strikeFrames: readonly number[];
}

export const WORK_STROKES: Readonly<Record<StrokeWork, WorkStroke>> = {
  /** Hammering: builders, repairers, and workers preparing at their building. */
  build: { sound: 'hammerBuild', loopFrames: 80, strikeFrames: [7, 47] },
  chop: { sound: 'axeChop', loopFrames: 40, strikeFrames: [12] },
  mine: { sound: 'pickStone', loopFrames: 112, strikeFrames: [8, 64] },
  /** Working_B: the sweeps of reaping. Silent until there is a scythe recording. */
  reap: { sound: null, loopFrames: 76, strikeFrames: [4, 24, 43, 61] },
};

/** A tree felled or a rock used up. */
export const DEPLETED_SOUNDS: Readonly<Record<DecorationKind, SoundId>> = {
  tree: 'treeFall',
  rock: 'rockCrumble',
};
