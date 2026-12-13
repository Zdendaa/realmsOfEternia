import {
  DEFAULT_FACTION,
  FACTION_VOICES,
  UNIT_VOICES,
  type FactionId,
  type SoundId,
} from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import {
  takesOrders,
  type BuildingInstance,
  type Command,
  type GameState,
  type UnitInstance,
} from '@roe/sim';
import { useSelectionStore } from '../state/selectionStore';
import {
  buildingNewlySelected,
  canAnswer,
  createAnswerGate,
  createOrderSpamGate,
  orderedUnits,
  selectionGrew,
} from './acknowledge';
import { playSound } from './engine';

const selectGate = createAnswerGate();
const orderGate = createOrderSpamGate();

/** The faction whose voices `player`'s units answer with (the Humans when the match has no factions). */
export const voiceFaction = (state: Pick<GameState, 'factions'>, player: PlayerId): FactionId =>
  state.factions?.[player] ?? DEFAULT_FACTION;

/**
 * The sound the first of `ids` that the player commands answers with: its own (the Wyvern's
 * screech), else its faction's.
 */
export function voiceFor(
  state: Pick<GameState, 'units' | 'factions'>,
  player: PlayerId,
  ids: readonly EntityId[],
  answer: 'greeting' | 'order',
): SoundId {
  const wanted = new Set(ids);
  const first = state.units.find((u) => wanted.has(u.id) && u.ownerId === player && takesOrders(u));
  const own = first ? UNIT_VOICES[first.type] : undefined;
  return own ? own[answer] : FACTION_VOICES[voiceFaction(state, player)][answer];
}

/**
 * The units answer an accepted order of the local player's, unless it
 * is part of click spam or comes within the sound's cooldown of the last answer.
 */
export function answerOrder(
  command: Command,
  state: Pick<GameState, 'units' | 'factions'>,
  player: PlayerId,
): void {
  const ids = orderedUnits(command);
  if (!ids || !canAnswer(state.units, ids, player)) return;
  if (orderGate(performance.now())) playSound(voiceFor(state, player, ids, 'order'));
}

/**
 * Selected units greet the player, and a building clicks. One greeting however many are
 * selected at once; the greeting’s cooldown keeps repeated selecting quiet.
 * Returns how to stop.
 */
export function startSelectionAnswers(
  game: () => Pick<GameState, 'factions'> & {
    units: readonly UnitInstance[];
    buildings: readonly BuildingInstance[];
  },
  player: PlayerId,
): () => void {
  return useSelectionStore.subscribe((now, before) => {
    if (selectionGrew(before.units, now.units)) {
      const state = game();
      if (canAnswer(state.units, now.units, player)) {
        const had = new Set(before.units);
        const added = now.units.filter((id) => !had.has(id));
        playSound(voiceFor(state, player, added, 'greeting'));
      }
    } else if (
      buildingNewlySelected(before.building, now.building, game().buildings) &&
      selectGate(performance.now())
    ) {
      playSound('buildingSelect');
    }
  });
}
