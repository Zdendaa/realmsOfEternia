import { CAVE_RULES } from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import type { CaveState } from '@roe/sim';

/**
 * What the player is told of the cave, worked out from its public state (the world noise
 * and the dragon's mode; never another player's share). Pure, so it is tested alone.
 */

/** How full the omen meter is, 0..1: the noise as a share of the wake level. */
export const omenFill = (noise: number): number => Math.min(1, noise / CAVE_RULES.wake);

/** Where the ground starts to tremble on the meter (a share of its length). */
export const TREMBLE_MARK = CAVE_RULES.tremble / CAVE_RULES.wake;

/** Whole seconds left on the countdown to the dragon waking, or null when it isn't counting. */
export function countdownSeconds(cave: Pick<CaveState, 'dragon'>): number | null {
  const { dragon } = cave;
  if (dragon.mode !== 'asleep' || dragon.stir <= 0) return null;
  return Math.max(0, Math.ceil((CAVE_RULES.stirTicks - dragon.stir) / SIMULATION_TICK_RATE));
}

/** Whether the meter shows at all: something is going on in the cave. */
export const omenShows = (cave: Pick<CaveState, 'noise' | 'dragon'>): boolean =>
  cave.noise > 0 || cave.dragon.mode === 'awake' || cave.dragon.mode === 'returning';

/** Camera shake limits (world units of camera movement). */
export const SHAKE = {
  /** Faint tremor from the tremble level up to the wake level. */
  tremorMin: 0.025,
  tremorMax: 0.07,
  /** While the countdown runs. */
  stirring: 0.1,
  /** An awake dragon at 0 distance; it fades out over `dragonReach`. */
  dragon: 0.14,
  dragonReach: 50,
} as const;

/**
 * How hard the camera shakes: the omen of the digging (a faint tremor, harder once the
 * countdown runs) and an awake dragon's steps when it is near the camera. 0 when calm.
 */
export function shakeAmount(
  cave: Pick<CaveState, 'noise' | 'dragon'>,
  dragonDistance: number | null,
): number {
  const { dragon, noise } = cave;
  if (dragon.mode === 'slain') return 0;
  let amount = 0;
  if (dragon.mode === 'asleep') {
    if (dragon.stir > 0) amount = SHAKE.stirring;
    else if (noise >= CAVE_RULES.tremble) {
      const t = Math.min(1, (noise - CAVE_RULES.tremble) / (CAVE_RULES.wake - CAVE_RULES.tremble));
      amount = SHAKE.tremorMin + (SHAKE.tremorMax - SHAKE.tremorMin) * t;
    }
  } else if (dragon.mode === 'awake' && dragonDistance !== null) {
    amount = SHAKE.dragon * Math.max(0, 1 - dragonDistance / SHAKE.dragonReach);
  }
  return amount;
}

/** The banner for a change in the cave, or null. */
export function omenNews(
  before: Pick<CaveState, 'trembling' | 'dragon'>,
  after: Pick<CaveState, 'trembling' | 'dragon'>,
): string | null {
  if (before.dragon.mode !== after.dragon.mode) {
    switch (after.dragon.mode) {
      case 'awake':
        return 'The dragon wakes!';
      case 'returning':
        return before.dragon.mode === 'asleep' ? 'The dragon wakes!' : 'The dragon turns back';
      case 'asleep':
        return 'The dragon sleeps again';
      case 'slain':
        return 'The dragon is slain';
    }
  }
  if (!before.trembling && after.trembling) return 'The ground trembles';
  return null;
}
