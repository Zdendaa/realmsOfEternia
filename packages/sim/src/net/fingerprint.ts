import { hashState } from '../save/hash.js';
import type { Match } from '../match/setup.js';
import { worldFingerprint } from '../world/fingerprint.js';

/**
 * Two machines built the same match while these are equal: the world (terrain, water,
 * walkable ground, trees and rocks) and the first state.
 */
export const matchFingerprint = ({ world, state }: Match): string =>
  `${worldFingerprint(world)}-${hashState(state)}`;
