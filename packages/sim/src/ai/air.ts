import { isFlying, trainsOf, type AiDifficultyDefinition } from '@roe/game-data';
import type { AiKnowledge } from './knowledge.js';
import type { AiState } from './state.js';

/**
 * Whether the computer player has reason to expect air raids: an enemy flier in sight, or
 * an enemy building that trains them in what it remembers. It keeps no state of its own
 * (a flier out of sight is forgotten; its Roost is not).
 */
export function airThreat(
  knowledge: AiKnowledge,
  memory: Pick<AiState, 'sightings'>,
  difficulty: Pick<AiDifficultyDefinition, 'answersAir'>,
): boolean {
  if (!difficulty.answersAir) return false;
  if (knowledge.enemyUnits.some((u) => isFlying(u.type))) return true;
  return memory.sightings.some(
    (s) => knowledge.isEnemy(s.owner) && trainsOf(s.type).some((kind) => isFlying(kind)),
  );
}
