import { isFlying } from '@roe/game-data';
import type { UnitInstance } from '@roe/sim';

/** How high a flier hovers above the ground (world units), and how much it bobs. */
export const FLY_HEIGHT = 3.4;
const BOB = 0.22;
/** A flier that dies drops to the ground in this many seconds. */
const FALL_SECONDS = 0.7;

/** Height above the ground of `unit` this frame: hovering with a slow bob, falling when dead. */
export function flightLift(
  unit: Pick<UnitInstance, 'type' | 'id'>,
  time: number,
  deathElapsed: number | null,
) {
  if (!isFlying(unit.type)) return 0;
  const hover = FLY_HEIGHT + Math.sin(time * 2.2 + unit.id) * BOB;
  if (deathElapsed === null) return hover;
  return hover * Math.max(0, 1 - deathElapsed / FALL_SECONDS);
}
