import { UNITS } from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import type { Command, UnitInstance } from '@roe/sim';

/**
 * A voice line when units are selected and another when they are given an order,
 * the same for every unit; a click when a building is selected. They come from the player's own input, once an order
 * is accepted: at once, in multiplayer too.
 */

/** No two building clicks closer together than this. */
export const ACKNOWLEDGE_GAP_MS = 300;

/** This many orders within the window are click spam, which gets no answer. */
export const ORDER_SPAM_COUNT = 3;
export const ORDER_SPAM_WINDOW_MS = 1000;

/** Whether any of `ids` is a living unit the player commands. */
export function canAnswer(
  units: readonly UnitInstance[],
  ids: readonly EntityId[],
  player: PlayerId,
): boolean {
  const wanted = new Set(ids);
  return units.some(
    (u) =>
      wanted.has(u.id) && u.ownerId === player && u.diedAt === null && UNITS[u.type].controllable,
  );
}

/** The units given an order they answer; null for every other command. */
export function orderedUnits(command: Command): readonly EntityId[] | null {
  switch (command.type) {
    case 'moveUnits':
    case 'attack':
    case 'attackMove':
    case 'gather':
    case 'assignBuilders':
    case 'repair':
    case 'revive':
      return command.unitIds;
    // Serfs selected while placing go straight to build it.
    case 'placeBuilding':
    case 'placeWall':
      return command.builderIds ?? null;
    // Stopping is quiet; abilities are heard as they take effect.
    default:
      return null;
  }
}

/** Whether the selection gained a unit (not merely lost one, as when one dies). */
export const selectionGrew = (before: readonly EntityId[], after: readonly EntityId[]) => {
  const had = new Set(before);
  return after.some((id) => !had.has(id));
};

/**
 * Whether a building has just been selected that stands in the game. A building the game
 * selects ahead of time (the gate a wall segment is turning into) isn't there yet, so it
 * stays quiet: the order that made it has its own sound.
 */
export const buildingNewlySelected = (
  before: EntityId | null,
  after: EntityId | null,
  buildings: readonly { id: EntityId }[],
) => after !== null && after !== before && buildings.some((b) => b.id === after);

/** Lets an answer through unless one was just given. */
export function createAnswerGate() {
  let last = -Infinity;
  return (now: number) => {
    if (now - last < ACKNOWLEDGE_GAP_MS) return false;
    last = now;
    return true;
  };
}

/**
 * Told of every order, answered or not; says whether it may be answered. Spam stays
 * quiet for as long as it goes on.
 */
export function createOrderSpamGate() {
  let recent: number[] = [];
  return (now: number) => {
    recent = [...recent.filter((at) => now - at < ORDER_SPAM_WINDOW_MS), now];
    return recent.length < ORDER_SPAM_COUNT;
  };
}
