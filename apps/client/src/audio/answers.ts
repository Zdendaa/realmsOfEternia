import type { SoundId } from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import type { Command, UnitInstance } from '@roe/sim';
import { useSelectionStore } from '../state/selectionStore';
import { canAnswer, createAnswerGate, orderedUnits, selectionGrew } from './acknowledge';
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

/** Units answer when they are selected. Returns how to stop. */
export function startSelectionAnswers(
  units: () => readonly UnitInstance[],
  player: PlayerId,
): () => void {
  return useSelectionStore.subscribe((now, before) => {
    if (selectionGrew(before.units, now.units)) {
      answer('unitSelect', selectGate, units(), now.units, player);
    }
  });
}
