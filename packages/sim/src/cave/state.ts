import type { EntityId, PlayerId } from '@roe/shared';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { createUnit, type UnitInstance } from '../state/units.js';
import type { SimWorld } from '../world/createWorld.js';

/** Where the dragon is in its cycle (see `docs/phase-9c-c5-design.md`). */
export type DragonState =
  /** `stir`: ticks the cave's noise has stayed at the wake level (the countdown). */
  | { mode: 'asleep'; stir: number }
  /**
   * Out for the Town Hall of `target`, the loudest digger. `since`: the tick it woke;
   * `quietSince`: the tick it last had nothing to do (no target, at its goal), or null.
   */
  | { mode: 'awake'; target: PlayerId; since: number; quietSince: number | null }
  /** Walking home to its lair, ignoring everything. */
  | { mode: 'returning' }
  /** Dead for good; `by` is the owner of the killing blow. */
  | { mode: 'slain'; by: PlayerId | null; at: number };

/**
 * The noise of digging in a cave, and its dragon. Present only on maps whose cave has a
 * lair, so every other map's state is exactly what it was before.
 */
export interface CaveState {
  /** Noise of the whole cave (integer). Public: the omen meter. */
  readonly noise: number;
  /** Each digger's own share (integer). A player sees only their own. */
  readonly byPlayer: Readonly<Record<PlayerId, number>>;
  readonly dragonId: EntityId;
  readonly dragon: DragonState;
  /** The cave's noise was at the tremble level and has not yet fallen below its reset. */
  readonly trembling: boolean;
}

/** The sleeping dragon in its lair (null for a world without a lair), and the cave state. */
export function spawnDragon(
  world: SimWorld,
  nextEntityId: EntityId,
): { unit: UnitInstance; cave: CaveState; nextEntityId: EntityId } | null {
  const lair = world.cave?.lair;
  if (!lair) return null;
  const dragon = createUnit(nextEntityId, 'dragon', MONSTER_PLAYER, lair);
  const unit: UnitInstance = {
    ...dragon,
    asleep: true,
    combat: dragon.combat && { ...dragon.combat, home: { x: lair.x, z: lair.z } },
  };
  return {
    unit,
    cave: {
      noise: 0,
      byPlayer: {},
      dragonId: unit.id,
      dragon: { mode: 'asleep', stir: 0 },
      trembling: false,
    },
    nextEntityId: nextEntityId + 1,
  };
}
