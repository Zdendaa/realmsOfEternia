import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  type AiBehavior,
  type AiDifficultyDefinition,
  type AiPersonalityDefinition,
} from '@roe/game-data';
import type { AiState } from './state.js';
import { isEndgame } from './timing.js';

/**
 * The difficulty and personality a computer player plays by on `tick`: those of its seat,
 * changed by its seat's overrides, which have the last word.
 */
export function playStyle(
  ai: Pick<AiState, 'difficulty' | 'personality' | 'overrides'>,
  tick: number,
): { difficulty: AiDifficultyDefinition; personality: AiPersonalityDefinition } {
  const own: AiDifficultyDefinition = AI_DIFFICULTIES[ai.difficulty];
  // In the endgame even the slowest builds at Normal's pace, or its economy starves.
  const { normal } = AI_DIFFICULTIES;
  const paced = isEndgame(tick)
    ? {
        ...own,
        maxSites: Math.max(own.maxSites, normal.maxSites),
        buildersPerSite: Math.max(own.buildersPerSite, normal.buildersPerSite),
        buildPauseSeconds: Math.min(own.buildPauseSeconds, normal.buildPauseSeconds),
      }
    : own;
  return {
    difficulty: { ...paced, ...ai.overrides?.difficulty },
    personality: { ...AI_PERSONALITIES[ai.personality], ...ai.overrides?.personality },
  };
}

/** Whether its seat has switched `behavior` off. */
export const isOff = (ai: Pick<AiState, 'overrides'>, behavior: AiBehavior) =>
  ai.overrides?.off?.includes(behavior) ?? false;
