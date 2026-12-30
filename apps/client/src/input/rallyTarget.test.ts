import type { BuildingInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import type { GroundTarget, PointerTarget } from './pointerTarget';
import { rallyTarget } from './rallyTarget';

const near = (x: number, z: number) => ({ x: x + 1, z });
const building = (id: number, ownerId: string) =>
  ({ id, ownerId, x: 10, z: 5 }) as BuildingInstance;
const ground = (more: Partial<GroundTarget> = {}) =>
  ({ reachable: { x: 3, z: 4 }, resource: null, harvestable: false, ...more }) as GroundTarget;
const at = (more: Partial<PointerTarget>): PointerTarget => ({
  unitId: null,
  enemyId: null,
  graveId: null,
  building: null,
  ground: ground(),
  ...more,
});
const of = (target: PointerTarget) => rallyTarget({ id: 1 }, target, 'me', near);

describe('rallyTarget', () => {
  it('takes the ground', () => {
    expect(of(at({}))).toEqual({ x: 3, z: 4 });
  });

  it('names a tree or rock with something left', () => {
    const resource = { id: 0, x: 7, z: 8 } as GroundTarget['resource'];
    expect(of(at({ ground: ground({ resource, harvestable: true }) }))).toEqual({
      x: 8,
      z: 8,
      nodeId: 0,
    });
  });

  it('names an own building, not another', () => {
    expect(of(at({ building: building(2, 'me') }))).toEqual({ x: 11, z: 5, targetId: 2 });
    expect(of(at({ building: building(2, 'foe') }))).toEqual({ x: 11, z: 5 });
  });

  it('clears on the building itself and ignores the sky', () => {
    expect(of(at({ building: building(1, 'me') }))).toBeNull();
    expect(of(at({ ground: null }))).toBeUndefined();
  });
});
