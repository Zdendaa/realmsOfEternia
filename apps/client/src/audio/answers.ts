import type { PlayerId } from '@roe/shared';
import type { BuildingInstance, Command, UnitInstance } from '@roe/sim';
import { useSelectionStore } from '../state/selectionStore';
import {
  buildingNewlySelected,
  canAnswer,
  createAnswerGate,
  orderedUnits,
  selectionGrew,
} from './acknowledge';
import { playSound } from './engine';

const selectGate = createAnswerGate();

/**
 * The units answer an accepted move or attack order of the local player's. Orders in
 * quick succession are answered once: the sound's own cooldown sees to it.
 */
export function answerOrder(
  command: Command,
  units: readonly UnitInstance[],
  player: PlayerId,
): void {
  const ids = orderedUnits(command);
  if (ids && canAnswer(units, ids, player)) playSound('unitOrder');
}

/**
 * Selected units greet the player, and a building clicks. One greeting however many are
 * selected at once; the greeting’s cooldown keeps repeated selecting quiet.
 * Returns how to stop.
 */
export function startSelectionAnswers(
  game: () => { units: readonly UnitInstance[]; buildings: readonly BuildingInstance[] },
  player: PlayerId,
): () => void {
  return useSelectionStore.subscribe((now, before) => {
    if (selectionGrew(before.units, now.units)) {
      if (canAnswer(game().units, now.units, player)) playSound('unitGreeting');
    } else if (
      buildingNewlySelected(before.building, now.building, game().buildings) &&
      selectGate(performance.now())
    ) {
      playSound('buildingSelect');
    }
  });
}
