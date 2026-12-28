import { createUnit, type BuildingInstance, type UnitInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { describeUnit, findAnomalies, lasting, type Drawn } from './stuckRules';

const house: BuildingInstance = {
  id: 9,
  type: 'house',
  x: 0,
  z: 0,
  rotation: 0,
  ownerId: 'p1',
  status: 'complete',
};

const serf = (patch: Partial<UnitInstance> = {}): UnitInstance => ({
  ...createUnit(1, 'serf', 'p1', { x: 2, z: 2 }),
  ...patch,
});

const drawn = (unit: UnitInstance, patch: Partial<Drawn> = {}) =>
  new Map([[unit.id, { x: unit.x, z: unit.z, activity: unit.activity, ...patch }]]);

const check = (unit: UnitInstance, picture = drawn(unit)) =>
  findAnomalies({ units: [unit], buildings: [house] }, picture, 'p1');

describe('stuck check', () => {
  it('finds nothing wrong with an idle serf drawn where it is', () => {
    expect(check(serf())).toEqual([]);
  });

  it('finds a serf still building a finished house', () => {
    const unit = serf({
      task: { kind: 'build', siteId: 9, slot: 0, manual: true },
      activity: 'working',
    });
    expect(check(unit)).toEqual(['#1 still has a build task for a site that is not one']);
  });

  it('finds a picture that differs from the simulation', () => {
    const unit = serf();
    expect(check(unit, drawn(unit, { activity: 'working', x: 20 }))).toEqual([
      '#1 is drawn working but is idle',
      '#1 is drawn far from where it is',
    ]);
    expect(check(unit, new Map())).toEqual(['#1 is not drawn']);
  });

  it('says that a worker takes no orders', () => {
    const worker = createUnit(
      2,
      'worker',
      'p1',
      { x: 0, z: 0 },
      {
        kind: 'work',
        buildingId: 9,
        phase: 'processing',
        target: -1,
        progress: 0,
      },
    );
    const line = describeUnit({ units: [worker], buildings: [house] }, worker, 'p1');
    expect(line).toContain('takes no orders');
  });

  it('reports only what lasts, once', () => {
    const keep = lasting(3);
    expect([keep(['a']), keep(['a']), keep(['a']), keep(['a'])]).toEqual([[], [], ['a'], []]);
    expect(keep([])).toEqual([]);
    expect(keep(['a'])).toEqual([]);
  });
});
