import { SIMULATION_TICK_RATE } from '@roe/shared';
import type { ManagerInput } from './manager.js';
import { mixSeed } from './schedule.js';

/** Seconds either side of the difficulty's time that the first attack may come. */
const ATTACK_JITTER = 60;

/** The tick of its first attack on a player: the difficulty's, a little early or late. */
export const firstAttackTick = ({ difficulty, memory }: ManagerInput) =>
  (difficulty.firstAttackSeconds +
    (mixSeed(memory.seed, 1) % (2 * ATTACK_JITTER)) -
    ATTACK_JITTER) *
  SIMULATION_TICK_RATE;
