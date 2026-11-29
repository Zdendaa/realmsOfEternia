import type { UnitKind } from '@roe/game-data';
import type { UnitInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import {
  ACKNOWLEDGE_GAP_MS,
  createAnswerGate,
  orderedUnits,
  selectionGrew,
  speakerOf,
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

describe('speakerOf', () => {
  it('gives one answer for a group: hero, soldier, archer, engine, serf', () => {
    const speaks = (...ids: number[]) => speakerOf(ARMY, ids, 'me');
    expect(speaks(1, 2, 3, 4, 5)).toBe('ackArchmage');
    expect(speaks(1, 2, 3, 4)).toBe('ackSoldier');
    expect(speaks(1, 2, 3)).toBe('ackArcher');
    expect(speaks(1, 2)).toBe('ackSiege');
    expect(speaks(1)).toBe('ackSerf');
  });

  it('is silent for workers, others’ units and no units', () => {
    expect(speakerOf(ARMY, [6], 'me')).toBeNull();
    expect(speakerOf(ARMY, [7], 'me')).toBeNull();
    expect(speakerOf(ARMY, [], 'me')).toBeNull();
  });
});

describe('answers', () => {
  it('come for orders to units, not for other commands', () => {
    expect(orderedUnits({ type: 'moveUnits', unitIds: [1], x: 0, z: 0 })).toEqual([1]);
    expect(orderedUnits({ type: 'recruitSerf', buildingId: 1 })).toBeNull();
  });

  it('come when the selection gains a unit, not when it only loses one', () => {
    expect(selectionGrew([], [1])).toBe(true);
    expect(selectionGrew([1, 2], [3])).toBe(true);
    expect(selectionGrew([1, 2], [1])).toBe(false);
    expect(selectionGrew([1], [1])).toBe(false);
  });

  it('keep their distance', () => {
    const gate = createAnswerGate();
    expect(gate(0)).toBe(true);
    expect(gate(ACKNOWLEDGE_GAP_MS - 1)).toBe(false);
    expect(gate(ACKNOWLEDGE_GAP_MS)).toBe(true);
  });
});
