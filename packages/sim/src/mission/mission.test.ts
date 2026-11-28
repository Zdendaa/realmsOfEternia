import { PROTOTYPE_MAP } from '@roe/game-data';
import type { MapDefinition, TriggerDefinition } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { FLAT_MAP, TOWN, waveTrigger } from '../test/fixtures.js';
import { createInitialState } from '../state/gameState.js';
import type { UnitInstance } from '../state/units.js';
import { createWorld } from '../world/createWorld.js';
import { FRESH_MISSION, missionIssue, nextWaveTrigger, runTriggers } from './mission.js';

const minions = [{ unit: 'skeletonMinion', count: 2 }];
const at = { x: 0, z: -30 };
/** Listed out of time order, two of them due together. */
const TRIGGERS: readonly TriggerDefinition[] = [
  waveTrigger('late', 20, at, minions),
  waveTrigger('first', 10, at, minions),
  waveTrigger('second', 10, at, minions),
];
const withTriggers = (triggers: readonly TriggerDefinition[]): MapDefinition => ({
  ...FLAT_MAP,
  mission: { triggers },
});

describe('mission triggers', () => {
  const world = createWorld(withTriggers(TRIGGERS), TOWN);
  const { buildings, nextEntityId } = createInitialState(world, { owner: 'alice' });
  const run = (mission = FRESH_MISSION, tick = 0) => {
    const units: UnitInstance[] = [];
    return { ...runTriggers(TRIGGERS, mission, tick, { buildings, units, nextEntityId }), units };
  };

  it('fire once, when their time comes, in the mission’s order', () => {
    const early = run(FRESH_MISSION, 99);
    expect(early.mission).toBe(FRESH_MISSION);
    expect(early.units).toEqual([]);

    const due = run(FRESH_MISSION, 100);
    expect(Object.keys(due.mission.fired)).toEqual(['first', 'second']);
    expect(due.units.map((u) => u.id)).toEqual([0, 1, 2, 3].map((i) => nextEntityId + i));
    expect(due.nextEntityId).toBe(nextEntityId + 4);

    const again = run(due.mission, 101);
    expect(again.mission).toBe(due.mission);
    expect(run(due.mission, 200).mission.fired).toEqual({ first: 100, second: 100, late: 200 });
  });

  it('are called early in order, then round again', () => {
    const next = (fired: Record<string, number>) => nextWaveTrigger(TRIGGERS, { fired })?.id;
    expect(next({})).toBe('late');
    expect(next({ late: 1 })).toBe('first');
    expect(next({ late: 1, first: 2, second: 3 })).toBe('late');
    expect(next({ late: 4, first: 2, second: 3 })).toBe('first');
    expect(nextWaveTrigger([], FRESH_MISSION)).toBeUndefined();
  });

  it('must have unique ids and a real time', () => {
    expect(missionIssue(PROTOTYPE_MAP)).toBeNull();
    const twice = withTriggers([...TRIGGERS, waveTrigger('first', 30, at, minions)]);
    expect(missionIssue(twice)).toMatch(/first/);
    expect(() => createWorld(twice, TOWN)).toThrow(/Bad mission/);
    expect(missionIssue(withTriggers([waveTrigger('x', -1, at, minions)]))).toMatch(/time/);
  });
});
