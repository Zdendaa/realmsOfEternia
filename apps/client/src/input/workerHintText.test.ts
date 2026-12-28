import { createUnit, type BuildingInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { workerHintText } from './workerHintText';

const quarry: BuildingInstance = {
  id: 4,
  type: 'quarry',
  x: 0,
  z: 0,
  rotation: 0,
  ownerId: 'p1',
  status: 'complete',
};

describe('workerHintText', () => {
  it('names the trade and the building', () => {
    const worker = createUnit(
      1,
      'worker',
      'p1',
      { x: 0, z: 0 },
      {
        kind: 'work',
        buildingId: 4,
        phase: 'waiting',
        target: -1,
        progress: 0,
      },
    );
    expect(workerHintText(worker, [quarry])).toBe(
      'Stonecutter: works for the Quarry and takes no orders',
    );
    expect(workerHintText(worker, [])).toBe('Worker: works on its own and takes no orders');
  });
});
