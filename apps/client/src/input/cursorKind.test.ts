import type { Decoration } from '@roe/shared';
import type { BuildingInstance } from '@roe/sim';
import { describe, expect, it, vi } from 'vitest';
// The live store reads `window` on import; the intents only need teams and damage.
vi.mock('../state/gameStore', () => ({
  LOCAL_PLAYER: 'local',
  useGameStore: { getState: () => ({ state: { teams: {}, buildingDamage: {} } }) },
}));
vi.mock('../render/fog/knowledge', () => ({ buildingInSight: () => true }));

import { attackMoveIntent, commandIntent, cursorFor, type SelectionKinds } from './cursorKind';
import type { GroundTarget, PointerTarget } from './pointerTarget';

const serfs: SelectionKinds = { units: true, fighters: false, hitsUnits: false, serfs: true };
const soldiers: SelectionKinds = { units: true, fighters: true, hitsUnits: true, serfs: false };

const tree = { id: 7, kind: 'tree', x: 3, y: 0, z: 4, scale: 0.7, rotation: 0 } as Decoration;
const house = { id: 3, type: 'house', ownerId: 'local', status: 'complete' } as BuildingInstance;

const ground = (over: Partial<GroundTarget> = {}): GroundTarget => ({
  x: 10,
  y: 0,
  z: 10,
  walkable: true,
  reachable: { x: 10, z: 10 },
  resource: null,
  harvestable: false,
  ...over,
});
const target = (over: Partial<PointerTarget> = {}): PointerTarget => ({
  unitId: null,
  enemyId: null,
  graveId: null,
  building: null,
  ground: ground(),
  ...over,
});

describe('right-click orders', () => {
  it('harvests a tree or rock serfs hit anywhere on its model', () => {
    const t = target({ ground: ground({ resource: tree, harvestable: true, walkable: false }) });
    expect(commandIntent(t, serfs)).toEqual({ kind: 'gather', node: tree });
    expect(cursorFor(t, serfs)).toBe('chop');
  });

  it('walks to the nearest reachable ground instead of rejecting a tree serfs cannot harvest', () => {
    const border = ground({ resource: tree, harvestable: false, reachable: { x: 1, z: 2 } });
    expect(commandIntent(target({ ground: border }), serfs)).toEqual({
      kind: 'move',
      destination: { x: 1, z: 2 },
    });
    // Soldiers just walk around trees.
    const t = target({ ground: ground({ resource: tree, harvestable: true }) });
    expect(commandIntent(t, soldiers).kind).toBe('move');
  });

  it('walks to the ground behind or beside a building instead of rejecting it', () => {
    // The ray hit the (tall) pick box of a house, but the ground there is walkable...
    expect(commandIntent(target({ building: house }), serfs)).toEqual({
      kind: 'move',
      destination: { x: 10, z: 10 },
    });
    // ...or is the house itself, so the units go to the nearest ground next to it.
    const onHouse = ground({ walkable: false, reachable: { x: 12, z: 10 } });
    expect(commandIntent(target({ building: house, ground: onHouse }), soldiers)).toEqual({
      kind: 'move',
      destination: { x: 12, z: 10 },
    });
  });

  it('still builds an own construction site', () => {
    const site = { ...house, status: 'construction' } as BuildingInstance;
    expect(commandIntent(target({ building: site }), serfs)).toEqual({ kind: 'build', siteId: 3 });
  });

  it('is blocked only when no ground is reachable at all', () => {
    const nowhere = ground({ walkable: false, reachable: null });
    expect(commandIntent(target({ ground: nowhere }), serfs).kind).toBe('blocked');
    expect(commandIntent(target({ ground: null }), serfs).kind).toBe('none');
  });

  it('attack-move goes to the reachable ground too', () => {
    const t = target({ ground: ground({ walkable: false, reachable: { x: 5, z: 6 } }) });
    expect(attackMoveIntent(t, soldiers)).toEqual({ kind: 'move', destination: { x: 5, z: 6 } });
  });
});
