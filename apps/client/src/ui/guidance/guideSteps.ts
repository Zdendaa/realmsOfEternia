import {
  BUILDINGS,
  buildingOfRole,
  isSerfKind,
  type BuildingId,
  type FactionId,
} from '@roe/game-data';
import { factionWords } from '../../state/factionWords';
import type { PlayerId } from '@roe/shared';
import type { GameState } from '@roe/sim';

/** One line of the first-match guide: what to do and how to tell it has been done. */
export interface GuideStep {
  id: string;
  text: string;
  /** The same in touch words, where it names mouse or keys. */
  touchText?: string;
  done: (state: GameState, player: PlayerId) => boolean;
}

const owns = (state: GameState, player: PlayerId, types: readonly (BuildingId | null)[]) =>
  state.buildings.some((b) => b.ownerId === player && types.includes(b.type));

const nameOf = (id: BuildingId | null) => (id ? BUILDINGS[id].name : '');

/**
 * The first minutes of a match in five steps, in the faction's own buildings. A step is
 * done once the state shows it (a step done earlier stays done in the panel: see
 * `FirstMatchGuide`).
 */
export function guideSteps(faction: FactionId): readonly GuideStep[] {
  const food = buildingOfRole(faction, faction === 'orc' ? 'field' : 'bakery');
  const barracks = buildingOfRole(faction, 'meleeTraining');
  const range = buildingOfRole(faction, 'rangedTraining');
  const mines = [buildingOfRole(faction, 'ironMine'), buildingOfRole(faction, 'goldMine')];
  const boars = faction === 'orc' ? 3 : 1;
  const { serfs } = factionWords(faction);
  return [
    {
      id: 'work',
      text: `Put your ${serfs} to work: select them, then right-click a tree or a rock. Press . to find idle ones.`,
      touchText: `Put your ${serfs} to work: select them, then tap a tree or a rock. The idle button finds idle ones.`,
      done: (state, player) =>
        state.units.some(
          (u) => u.ownerId === player && isSerfKind(u.type) && u.task.kind === 'gather',
        ),
    },
    {
      id: 'food',
      text:
        faction === 'orc'
          ? `Food is the limit of a horde: build a third ${nameOf(food)}.`
          : `Turn the Mill's flour into food: build a ${nameOf(food)}.`,
      done: (state, player) =>
        state.buildings.filter((b) => b.ownerId === player && b.type === food).length >= boars,
    },
    {
      id: 'barracks',
      text: `Build a ${nameOf(barracks)}${range && range !== barracks ? ` or an ${nameOf(range)}` : ''} from the building menu.`,
      done: (state, player) => owns(state, player, [barracks, range]),
    },
    {
      id: 'train',
      text: 'Select it and train your first soldier.',
      done: (state, player) => (state.stats[player]?.soldiersTrained ?? 0) >= 1,
    },
    {
      id: 'ore',
      text: 'Iron and gold lie under skeleton camps. Take your heroes and soldiers (F, then click) to clear one, then build a mine on the ore.',
      done: (state, player) => owns(state, player, mines),
    },
  ];
}
