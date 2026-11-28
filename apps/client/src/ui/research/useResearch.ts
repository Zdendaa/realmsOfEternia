import type { TechId } from '@roe/game-data';
import { researchOf } from '@roe/sim';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';

/**
 * What the local player has researched. The list is a new array only when research
 * finishes (state is immutable), so components re-render only then.
 */
export const useResearched = (): readonly TechId[] =>
  useGameStore((s) => researchOf(s.state.research, LOCAL_PLAYER).done);

/** The technology still missing for something that needs `requires`, or null. */
export const missingTech = (
  done: readonly TechId[],
  requires: TechId | undefined,
): TechId | null => (requires !== undefined && !done.includes(requires) ? requires : null);
