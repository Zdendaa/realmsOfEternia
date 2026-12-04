import type { BuildingInstance, UnitInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { builderSlots } from './builderSlots';

const site = (id: number, status: BuildingInstance['status'] = 'construction') =>
  ({ id, type: 'house', x: 0, z: 0, rotation: 0, ownerId: 'local', status }) as BuildingInstance;

const serf = (task: UnitInstance['task'], activity: UnitInstance['activity'] = 'idle') =>
  ({ type: 'serf', task, activity }) as UnitInstance;

const build = (siteId: number, slot: number) =>
  ({ kind: 'build', siteId, slot, manual: false }) as UnitInstance['task'];

describe('builder slots', () => {
  it('has one free slot per builder the building takes, for construction sites only', () => {
    const slots = builderSlots({ buildings: [site(1), site(2, 'complete')], units: [] });
    expect([...slots.keys()]).toEqual([1]);
    expect(slots.get(1)).toEqual(['free', 'free', 'free', 'free']); // a house takes four
  });

  it('shows who is on the way, fetching or at work', () => {
    const fetching = {
      kind: 'deliver',
      siteId: 1,
      slot: 2,
      manual: false,
      resource: 'wood',
      amount: 3,
      phase: 'toStorage',
    } as UnitInstance['task'];
    const slots = builderSlots({
      buildings: [site(1)],
      units: [
        serf(build(1, 0), 'working'),
        serf(build(1, 1), 'walking'),
        serf(fetching, 'walking'),
        serf({ kind: 'idle' } as UnitInstance['task']),
      ],
    });
    expect(slots.get(1)).toEqual(['working', 'taken', 'taken', 'free']);
  });

  it('ignores builders of sites that are gone and slots beyond the building', () => {
    const slots = builderSlots({
      buildings: [site(1)],
      units: [serf(build(9, 0), 'working'), serf(build(1, 7), 'working')],
    });
    expect(slots.get(1)).toEqual(['free', 'free', 'free', 'free']);
  });
});
