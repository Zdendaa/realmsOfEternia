import { RESOURCE_IDS, type ResourceAmounts, type SettlementLayout } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { CommandResult } from '../commands/applyCommand.js';
import { parseCommand, type Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { hashState } from '../save/hash.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { remainingAmount } from '../state/resourceNodes.js';
import type { UnitInstance } from '../state/units.js';
import { FLAT_MAP, FOREST_MAP } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';
import { trainTicks } from './training.js';

const CAMP: SettlementLayout = {
  buildings: [
    { building: 'townHall', x: 0, z: 0, rotation: 0 },
    { building: 'barracks', x: 16, z: 0, rotation: 0 },
    { building: 'house', x: -16, z: 0, rotation: 0 },
  ],
  paths: [],
  pathWidth: 2,
  ground: { square: [], mainPaths: [] },
  startingSerfs: 2,
};
const HALL = 1;
const BARRACKS = 2;
const HOUSE = 3;
const POINT = { x: 20, z: 20 };

const world = createWorld(FLAT_MAP, CAMP);
const wooded = createWorld(FOREST_MAP, CAMP);
const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 100])) as ResourceAmounts;

function camp(on = world) {
  const initial = createInitialState(on, { owner: 'alice', players: ['bob'], resources: RICH });
  const ctx = createSimContext(on, initial, { dev: true });
  let state: GameState = initial;
  const game = {
    ctx,
    get state() {
      return state;
    },
    set state(next: GameState) {
      state = next;
    },
    step(issuer: PlayerId = 'alice', ...commands: Command[]): CommandResult[] {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer, command })),
      );
      state = result.state;
      return result.results;
    },
    rally(buildingId: number, target: Extract<Command, { type: 'setRally' }>['target']) {
      return game.step('alice', { type: 'setRally', buildingId, target })[0];
    },
    /** Trains a swordsman and runs until it is out. */
    train(): UnitInstance {
      const before = state.nextEntityId;
      game.step('alice', { type: 'trainUnit', buildingId: BARRACKS, unit: 'swordsman' });
      for (let i = 0; i < trainTicks('swordsman'); i++) game.step();
      return state.units.find((u) => u.id >= before) as UnitInstance;
    },
    recruit(): UnitInstance {
      game.step('alice', { type: 'recruitSerf', buildingId: HALL });
      return state.units.at(-1) as UnitInstance;
    },
  };
  return game;
}

describe('rally points', () => {
  it('send a trained soldier to the point, ready to fight on the way', () => {
    const game = camp();
    expect(game.rally(BARRACKS, POINT)?.ok).toBe(true);
    const unit = game.train();
    expect(unit.task.kind).toBe('attackMove');
    for (let i = 0; i < 600; i++) game.step();
    const there = game.state.units.find((u) => u.id === unit.id) as UnitInstance;
    expect(Math.hypot(there.x - POINT.x, there.z - POINT.z)).toBeLessThan(3);
  });

  it('change nothing while none is set, and leave no trace once cleared', () => {
    const plain = camp();
    const cleared = camp();
    plain.step();
    cleared.rally(BARRACKS, null);
    expect(hashState(cleared.state)).toBe(hashState(plain.state));
    cleared.rally(BARRACKS, POINT);
    cleared.rally(BARRACKS, null);
    expect('rallies' in cleared.state).toBe(false);
    expect(plain.train().task.kind).toBe('idle');
  });

  it('make a recruited serf harvest the tree at the point', () => {
    const game = camp(wooded);
    const tree = game.ctx.world.decorations.find(
      (d) => remainingAmount(game.ctx.world, game.state.resourceNodes, d.id) > 0,
    );
    if (!tree) throw new Error('the map has no tree');
    expect(game.rally(HALL, { x: tree.x, z: tree.z, nodeId: tree.id })?.ok).toBe(true);
    expect(game.recruit().task).toMatchObject({ kind: 'gather', nodeId: tree.id });
  });

  it('make a recruited serf help at a construction site', () => {
    const game = camp();
    game.step('alice', {
      type: 'placeBuilding',
      building: 'house',
      x: 0,
      z: 18,
      quarterTurns: 0,
    });
    const site = game.state.buildings.at(-1);
    if (site?.status !== 'construction') throw new Error('no site placed');
    game.rally(HALL, { x: site.x, z: site.z, targetId: site.id });
    expect(game.recruit().task).toMatchObject({ siteId: site.id });
  });

  it('are refused for others, for buildings that train nothing and off the map', () => {
    const game = camp();
    const command = { type: 'setRally', buildingId: BARRACKS, target: POINT } as const;
    expect(game.step('bob', command)[0]?.ok).toBe(false);
    expect(game.rally(HOUSE, POINT)).toMatchObject({ ok: false, check: { issues: ['noRally'] } });
    expect(game.rally(BARRACKS, { x: 1e6, z: 0 })?.ok).toBe(false);
    expect(game.state.rallies).toBeUndefined();
  });

  it('go with their building', () => {
    const game = camp();
    game.rally(BARRACKS, POINT);
    game.step('alice', { type: 'demolish', buildingId: BARRACKS });
    expect(game.state.rallies).toBeUndefined();
  });

  it('parse only well-formed commands', () => {
    const base = { type: 'setRally', buildingId: 2 };
    expect(parseCommand({ ...base, target: null })).toEqual({ ...base, target: null });
    expect(parseCommand({ ...base, target: { x: 1, z: 2, nodeId: 0, extra: 1 } })).toEqual({
      ...base,
      target: { x: 1, z: 2, nodeId: 0 },
    });
    expect(parseCommand(base)).toBeNull();
    expect(parseCommand({ ...base, target: { x: 1 } })).toBeNull();
    expect(parseCommand({ ...base, target: { x: 1, z: 2, targetId: -1 } })).toBeNull();
  });
});
