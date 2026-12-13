import { describe, expect, it } from 'vitest';
import { applyCommand } from '../commands/applyCommand.js';
import { createSimContext } from '../context/simContext.js';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { createInitialState } from '../state/gameState.js';
import { FLAT_MAP, TOWN } from '../test/fixtures.js';
import { createWorld } from '../world/createWorld.js';
import { takesOrders } from './takesOrders.js';

describe('takesOrders', () => {
  it('lets a player command the neutral monsters it owns, never the wild ones or workers', () => {
    expect(takesOrders({ type: 'orcGrunt', ownerId: 'alice' })).toBe(true);
    expect(takesOrders({ type: 'dragon', ownerId: 'alice' })).toBe(true);
    expect(takesOrders({ type: 'orcGrunt', ownerId: MONSTER_PLAYER })).toBe(false);
    expect(takesOrders({ type: 'orcBrute', ownerId: null })).toBe(false);
    expect(takesOrders({ type: 'worker', ownerId: 'alice' })).toBe(false);
    expect(takesOrders({ type: 'swordsman', ownerId: 'alice' })).toBe(true);
  });

  it('obeys a move order after a debug spawn of monsters for the issuer', () => {
    const world = createWorld(FLAT_MAP, TOWN);
    const state = createInitialState(world, { owner: 'alice' });
    const ctx = createSimContext(world, state, { dev: true });
    const spawned = applyCommand(ctx, state, 'alice', {
      type: 'debugSpawn',
      unit: 'orcGrunt',
      count: 3,
      x: 5,
      z: 5,
    });
    const ids = spawned.state.units.filter((u) => u.type === 'orcGrunt').map((u) => u.id);
    expect(ids).toHaveLength(3);
    const moved = applyCommand(ctx, spawned.state, 'alice', {
      type: 'moveUnits',
      unitIds: ids,
      x: 9,
      z: 9,
    });
    expect(moved.ok).toBe(true);
    const changed = (after: typeof moved.state) =>
      after.units.filter(
        (u) => ids.includes(u.id) && u !== spawned.state.units.find((s) => s.id === u.id),
      );
    expect(changed(moved.state)).toHaveLength(3);
    // Someone else's grunts take no orders from alice.
    const foreign = applyCommand(ctx, spawned.state, 'bob', {
      type: 'moveUnits',
      unitIds: ids,
      x: 9,
      z: 9,
    });
    expect(changed(foreign.state)).toHaveLength(0);
  });
});
