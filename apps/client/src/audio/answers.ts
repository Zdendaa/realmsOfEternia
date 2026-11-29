import type { EntityId, PlayerId } from '@roe/shared';
import type { Command, UnitInstance } from '@roe/sim';
import { useSelectionStore } from '../state/selectionStore';
import { createAnswerGate, orderedUnits, selectionGrew, speakerOf } from './acknowledge';
import { playSound } from './engine';

const gate = createAnswerGate();

function answer(units: readonly UnitInstance[], ids: readonly EntityId[], player: PlayerId) {
  const sound = speakerOf(units, ids, player);
  if (sound && gate(performance.now())) playSound(sound);
}

/** The ordered units answer an accepted order of the local player's. */
export function answerOrder(
  command: Command,
  units: readonly UnitInstance[],
  player: PlayerId,
): void {
  const ids = orderedUnits(command);
  if (ids) answer(units, ids, player);
}

/** Units answer when they are selected. Returns how to stop. */
export function startSelectionAnswers(
  units: () => readonly UnitInstance[],
  player: PlayerId,
): () => void {
  return useSelectionStore.subscribe((now, before) => {
    if (selectionGrew(before.units, now.units)) answer(units(), now.units, player);
  });
}
