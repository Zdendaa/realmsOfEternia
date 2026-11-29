import type { SoundId } from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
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

// Selecting and ordering each keep their own distance, so an order given right after a
// selection is still heard.
const selectGate = createAnswerGate();
const orderGate = createAnswerGate();

function answer(
  sound: SoundId,
  gate: (now: number) => boolean,
  units: readonly UnitInstance[],
  ids: readonly EntityId[],
  player: PlayerId,
) {
  if (canAnswer(units, ids, player) && gate(performance.now())) playSound(sound);
}

/** The ordered units answer an accepted order of the local player's. */
export function answerOrder(
  command: Command,
  units: readonly UnitInstance[],
  player: PlayerId,
): void {
  const ids = orderedUnits(command);
  if (ids) answer('unitOrder', orderGate, units, ids, player);
}

/** Selecting units or a building sounds, with one sound. Returns how to stop. */
export function startSelectionAnswers(
  game: () => { units: readonly UnitInstance[]; buildings: readonly BuildingInstance[] },
  player: PlayerId,
): () => void {
  return useSelectionStore.subscribe((now, before) => {
    if (selectionGrew(before.units, now.units)) {
      answer('unitSelect', selectGate, game().units, now.units, player);
    } else if (
      buildingNewlySelected(before.building, now.building, game().buildings) &&
      selectGate(performance.now())
    ) {
      playSound('unitSelect');
    }
  });
}
