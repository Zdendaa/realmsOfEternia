import { ACKNOWLEDGEMENT_ORDER, UNIT_ACKNOWLEDGEMENTS, type SoundId } from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import type { Command, UnitInstance } from '@roe/sim';

/**
 * A short answer from the units when they are selected or take an order. It comes from
 * the player's own input, once the order is accepted: at once, in multiplayer too.
 */

/** No two answers closer together than this, whoever gives them. */
export const ACKNOWLEDGE_GAP_MS = 300;

/** Which of `ids` answers: one voice for the group; null when none of them can. */
export function speakerOf(
  units: readonly UnitInstance[],
  ids: readonly EntityId[],
  player: PlayerId,
): SoundId | null {
  const wanted = new Set(ids);
  let best = ACKNOWLEDGEMENT_ORDER.length;
  for (const unit of units) {
    if (!wanted.has(unit.id) || unit.ownerId !== player || unit.diedAt !== null) continue;
    const sound = UNIT_ACKNOWLEDGEMENTS[unit.type];
    const rank = sound ? ACKNOWLEDGEMENT_ORDER.indexOf(sound) : -1;
    if (rank >= 0 && rank < best) best = rank;
  }
  return ACKNOWLEDGEMENT_ORDER[best] ?? null;
}

/** The units an order is given to; null for commands that aren't orders to units. */
export function orderedUnits(command: Command): readonly EntityId[] | null {
  switch (command.type) {
    case 'moveUnits':
    case 'attack':
    case 'attackMove':
    case 'stop':
    case 'assignBuilders':
    case 'gather':
    case 'repair':
    case 'revive':
      return command.unitIds;
    // Abilities are heard as they take effect.
    default:
      return null;
  }
}

/** Whether the selection gained a unit (not merely lost one, as when one dies). */
export const selectionGrew = (before: readonly EntityId[], after: readonly EntityId[]) => {
  const had = new Set(before);
  return after.some((id) => !had.has(id));
};

/** Lets an answer through unless one was just given. */
export function createAnswerGate() {
  let last = -Infinity;
  return (now: number) => {
    if (now - last < ACKNOWLEDGE_GAP_MS) return false;
    last = now;
    return true;
  };
}
