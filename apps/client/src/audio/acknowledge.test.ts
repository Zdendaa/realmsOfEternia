import type { UnitKind } from '@roe/game-data';
import type { Command, UnitInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import {
  ACKNOWLEDGE_GAP_MS,
  buildingNewlySelected,
  canAnswer,
  createAnswerGate,
  createOrderSpamGate,
  ORDER_SPAM_WINDOW_MS,
  orderedUnits,
  selectionGrew,
} from './acknowledge';

const unit = (id: number, type: UnitKind, ownerId = 'me') =>
  ({ id, type, ownerId, diedAt: null }) as UnitInstance;

const ARMY = [
  unit(1, 'serf'),
  unit(2, 'catapult'),
  unit(3, 'archer'),
  unit(4, 'spearman'),
  unit(5, 'archmage'),
  unit(6, 'worker'),
  unit(7, 'swordsman', 'foe'),
];

describe('canAnswer', () => {
  it('answers for any unit the player commands', () => {
    for (const id of [1, 2, 3, 4, 5]) expect(canAnswer(ARMY, [id], 'me')).toBe(true);
    expect(canAnswer(ARMY, [6, 1], 'me')).toBe(true);
  });

  it('is silent for workers, others’ units and no units', () => {
    expect(canAnswer(ARMY, [6], 'me')).toBe(false);
    expect(canAnswer(ARMY, [7], 'me')).toBe(false);
    expect(canAnswer(ARMY, [], 'me')).toBe(false);
  });
});

describe('answers', () => {
  it('come for orders to units, not for other commands', () => {
    expect(orderedUnits({ type: 'moveUnits', unitIds: [1], x: 0, z: 0 })).toEqual([1]);
    expect(orderedUnits({ type: 'attackMove', unitIds: [2], x: 0, z: 0 })).toEqual([2]);
    expect(orderedUnits({ type: 'attack', unitIds: [3], targetId: 7 } as Command)).toEqual([3]);
    expect(orderedUnits({ type: 'gather', unitIds: [1], nodeId: 7 } as Command)).toEqual([1]);
    expect(orderedUnits({ type: 'assignBuilders', unitIds: [2], siteId: 7 })).toEqual([2]);
    expect(orderedUnits({ type: 'repair', unitIds: [3], buildingId: 7 })).toEqual([3]);
    expect(orderedUnits({ type: 'revive', unitIds: [4], graveId: 7 })).toEqual([4]);
    expect(orderedUnits({ type: 'stop', unitIds: [1] })).toBeNull();
    expect(orderedUnits({ type: 'recruitSerf', buildingId: 1 })).toBeNull();
    // Serfs selected while placing are sent to build: they answer; without them, nobody.
    const house = {
      type: 'placeBuilding',
      building: 'house',
      x: 0,
      z: 0,
      quarterTurns: 0,
    } as const;
    expect(orderedUnits({ ...house, builderIds: [1] })).toEqual([1]);
    expect(orderedUnits(house)).toBeNull();
    expect(orderedUnits({ type: 'demolish', buildingId: 1 })).toBeNull();
  });

  it('come when the selection gains a unit, not when it only loses one', () => {
    expect(selectionGrew([], [1])).toBe(true);
    expect(selectionGrew([1, 2], [3])).toBe(true);
    expect(selectionGrew([1, 2], [1])).toBe(false);
    expect(selectionGrew([1], [1])).toBe(false);
  });

  it('come when a building that stands is newly selected', () => {
    const buildings = [{ id: 1 }, { id: 2 }];
    expect(buildingNewlySelected(null, 1, buildings)).toBe(true);
    expect(buildingNewlySelected(1, 2, buildings)).toBe(true);
    expect(buildingNewlySelected(1, 1, buildings)).toBe(false);
    expect(buildingNewlySelected(1, null, buildings)).toBe(false);
    // Selected ahead of time: a gate still to be made.
    expect(buildingNewlySelected(1, 99, buildings)).toBe(false);
  });

  it('are held back from the third order within the window, for as long as it goes on', () => {
    const spam = createOrderSpamGate();
    expect([0, 300, 600, 900, 1200, 1500].map(spam)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(spam(1500 + ORDER_SPAM_WINDOW_MS)).toBe(true);
  });

  it('are allowed for orders given at a deliberate pace', () => {
    const spam = createOrderSpamGate();
    expect([0, 500, 1000, 1500, 2000].map(spam)).toEqual([true, true, true, true, true]);
  });

  it('keep their distance', () => {
    const gate = createAnswerGate();
    expect(gate(0)).toBe(true);
    expect(gate(ACKNOWLEDGE_GAP_MS - 1)).toBe(false);
    expect(gate(ACKNOWLEDGE_GAP_MS)).toBe(true);
  });
});
