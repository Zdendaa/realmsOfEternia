import { AI_RULES } from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import type { ManagerInput } from './manager.js';
import { mixSeed } from './schedule.js';

/** Seconds either side of the difficulty's time that the first attack may come. */
const ATTACK_JITTER = 60;

/** Whether the match has gone on so long that it must come to an end (`AI_RULES`). */
export const isEndgame = (tick: number) =>
  tick >= AI_RULES.endgameMinutes * 60 * SIMULATION_TICK_RATE;

/**
 * The tick of its first attack on a player: the difficulty's time, stretched by its
 * personality, a little early or late.
 */
export const firstAttackTick = ({ difficulty, personality, memory }: ManagerInput) =>
  (Math.max(
    Math.round(difficulty.firstAttackSeconds * personality.attackTimeScale),
    personality.attackNotBeforeSeconds,
  ) +
    (mixSeed(memory.seed, 1) % (2 * ATTACK_JITTER)) -
    ATTACK_JITTER) *
  SIMULATION_TICK_RATE;
