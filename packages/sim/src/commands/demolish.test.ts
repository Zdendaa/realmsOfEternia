import {
  BUILDINGS,
  DEMOLITION_RULES,
  RESOURCE_IDS,
  TECHNOLOGIES,
  UNITS,
  type BuildingId,
  type ResourceAmounts,
  type ResourceCost,
} from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { isWalkable } from '../nav/navGrid.js';
import { populationOf } from '../economy/population.js';
import { createInitialState, type BuildingInstance, type GameState } from '../state/gameState.js';
import { FLAT_MAP, place, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';
import { shareOf } from './demolish.js';
import { parseCommand, type Command } from './types.js';

const world = createWorld(FLAT_MAP, TOWN);
const STOCK = 100;
const stockWith = (amount: number) =>
  Object.fromEntries(RESOURCE_IDS.map((id) => [id, amount])) as ResourceAmounts;

/** `base` plus `cost` (a refund), for every resource. */
const plus = (base: number, ...costs: ResourceCost[]) =>
  Object.fromEntries(
    RESOURCE_IDS.map((id) => [id, base + costs.reduce((sum, c) => sum + (c[id] ?? 0), 0)]),
  );

/**
 * Alice's town (Town Hall at the origin, five serfs, 100 of everything) with `extra`
 * finished buildings of hers east of it, ids from `firstId`; bob has a stock too.
 */
function game(extra: { type: BuildingId; x: number; z: number }[] = []) {
  const initial = createInitialState(world, { owner: 'alice', players: ['bob'] });
  const firstId = initial.nextEntityId;
  const buildings = extra.map((b, i): BuildingInstance => ({
    id: firstId + i,
    type: b.type,
    x: b.x,
    z: b.z,
    rotation: 0,
    ownerId: 'alice',
    status: 'complete',
  }));
  let state: GameState = {
    ...initial,
    buildings: [...initial.buildings, ...buildings],
    nextEntityId: firstId + buildings.length,
    stocks: { ...initial.stocks, alice: stockWith(STOCK), bob: stockWith(STOCK) },
  };
  const ctx = createSimContext(world, state);
  const g = {
    ctx,
    firstId,
    get state() {
      return state;
    },
    set(change: (s: GameState) => GameState) {
      state = change(state);
    },
    serfs: () => state.units.filter((u) => u.type === 'serf' && u.ownerId === 'alice'),
    building: (id: EntityId) => state.buildings.find((b) => b.id === id),
    unit: (id: EntityId) => state.units.find((u) => u.id === id),
    step(issuer: PlayerId = 'alice', ...commands: Command[]) {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer, command })),
      );
      state = result.state;
      return result.results;
    },
    /** One tick with `command` from alice; its issues ([] when accepted). */
    send(command: Command, issuer: PlayerId = 'alice') {
      const [result] = g.step(issuer, command);
      return result?.ok ? [] : (result?.check.issues ?? []);
    },
    run(ticks: number, until?: () => boolean) {
      for (let i = 0; i < ticks; i++) {
        g.step();
        if (until?.()) return i + 1;
      }
      return ticks;
    },
  };
  return g;
}

describe('commands: builders on placement and demolish', () => {
  it('parses builders and demolish, and rejects malformed ones', () => {
    expect(parseCommand({ ...place('house', 4, 4), builderIds: [3, 3, 4] })).toEqual({
      ...place('house', 4, 4),
      builderIds: [3, 4],
    });
    expect(parseCommand({ ...place('house', 4, 4), builderIds: [] })).toBeNull();
    expect(parseCommand({ ...place('house', 4, 4), builderIds: ['3'] })).toBeNull();
    expect(
      parseCommand({
        type: 'placeWall',
        building: 'palisade',
        from: { x: 0, z: 0 },
        to: { x: 4, z: 0 },
        builderIds: [5],
      }),
    ).toMatchObject({ builderIds: [5] });
    expect(parseCommand({ type: 'demolish', buildingId: 7, extra: 1 })).toEqual({
      type: 'demolish',
      buildingId: 7,
    });
    expect(parseCommand({ type: 'demolish', buildingId: 0 })).toBeNull();
  });
});

describe('placing with serfs selected', () => {
  it('sends the selected serfs to build the new site at once', () => {
    const g = game();
    const [a, b] = g.serfs().map((u) => u.id) as [EntityId, EntityId];
    const siteId = g.state.nextEntityId;
    expect(g.send({ ...place('house', 20, 0), builderIds: [a, b] })).toEqual([]);
    // Builders (already off to fetch material for it in the same tick).
    for (const id of [a, b]) {
      const task = g.unit(id)?.task;
      expect(task?.kind === 'build' || task?.kind === 'deliver').toBe(true);
      expect(task).toMatchObject({ siteId, manual: true });
    }
    // The other serfs keep what they were doing (nothing: idle, until they look for work).
    const others = g.serfs().filter((u) => u.id !== a && u.id !== b);
    expect(others.every((u) => u.task.kind !== 'build' || u.task.siteId !== siteId)).toBe(true);

    // They build it to the end.
    const ticks = g.run(3000, () => g.building(siteId)?.status === 'complete');
    expect(ticks).toBeLessThan(3000);
  });

  it('without serfs selected, places the site as before', () => {
    const g = game();
    const siteId = g.state.nextEntityId;
    expect(g.send(place('house', 20, 0))).toEqual([]);
    expect(g.building(siteId)?.status).toBe('construction');
    // Nobody is sent by the command (the site still draws a serf on its own, as any site).
    expect(g.serfs().some((u) => u.task.kind === 'build' && u.task.manual)).toBe(false);
  });

  it('ignores ids that are not the issuer’s serfs', () => {
    const g = game();
    const siteId = g.state.nextEntityId;
    // A building id and a made-up id: placed, nobody assigned.
    expect(g.send({ ...place('house', 20, 0), builderIds: [1, 9999] })).toEqual([]);
    expect(g.building(siteId)).toBeDefined();
    expect(g.serfs().some((u) => u.task.kind === 'build' && u.task.manual)).toBe(false);
    // Alice's serfs can't be sent by bob.
    const bobSite = g.state.nextEntityId;
    const ids = g.serfs().map((u) => u.id);
    expect(g.send({ ...place('house', -20, 0), builderIds: ids }, 'bob')).toEqual([]);
    expect(g.serfs().some((u) => u.task.kind === 'build' && u.task.siteId === bobSite)).toBe(false);
  });

  it('sends them to the first segment of a wall', () => {
    const g = game();
    const first = g.state.nextEntityId;
    const ids = g.serfs().map((u) => u.id);
    const issues = g.send({
      type: 'placeWall',
      building: 'palisade',
      from: { x: 20, z: -10 },
      to: { x: 20, z: 0 },
      builderIds: ids,
    });
    expect(issues).toEqual([]);
    expect(g.serfs().filter((u) => u.task.kind === 'build').length).toBeGreaterThan(0);
    for (const serf of g.serfs()) {
      if (serf.task.kind === 'build') expect(serf.task.siteId).toBe(first);
    }
  });
});

describe('demolish', () => {
  it('rounds refunds down, so cancelling a site never gives everything back', () => {
    expect(shareOf({ wood: 4, stone: 2 }, 0.9)).toEqual({ wood: 3, stone: 1 });
    expect(shareOf({ wood: 4, stone: 2 }, 0.5)).toEqual({ wood: 2, stone: 1 });
    expect(shareOf({ wood: 10, stone: 1 }, 0.9)).toEqual({ wood: 9 });
  });

  it('cancels a construction site: most of its cost back, builders idle, ground free', () => {
    const g = game();
    const siteId = g.state.nextEntityId;
    const ids = g.serfs().map((u) => u.id);
    g.send({ ...place('barracks', 20, 0), builderIds: ids });
    g.run(40); // builders fetch material and start
    expect(isWalkable(g.ctx.nav, 20, 0)).toBe(false);
    const carriers = () => g.state.units.filter((u) => u.carrying?.siteId === siteId);

    expect(g.send({ type: 'demolish', buildingId: siteId })).toEqual([]);
    expect(g.building(siteId)).toBeUndefined();
    expect(g.state.construction[siteId]).toBeUndefined();
    const cost = BUILDINGS.barracks.cost;
    // Paid in full at placement, 90 % back (rounded per resource).
    expect(g.state.stocks.alice).toEqual(
      plus(STOCK, shareOf(cost, DEMOLITION_RULES.siteRefund), negate(cost)),
    );
    expect(carriers()).toHaveLength(0);
    for (const id of ids) {
      const task = g.unit(id)?.task;
      expect(task?.kind === 'build' || task?.kind === 'deliver').toBe(false);
    }
    // The nav grid follows the next tick's context sync.
    g.step();
    expect(isWalkable(g.ctx.nav, 20, 0)).toBe(true);
  });

  it('demolishes a finished building: half its cost back, its worker leaves, no ruin', () => {
    const g = game([{ type: 'lumbermill', x: 20, z: 0 }]);
    const millId = g.firstId;
    g.run(5); // a worker is hired from the Town Hall's housing
    const worker = g.state.units.find(
      (u) => u.task.kind === 'work' && u.task.buildingId === millId,
    );
    if (!worker) throw new Error('no worker was hired');
    const population = populationOf(g.state, 'alice');
    const before = g.state.stocks.alice as ResourceAmounts;
    const carried = worker.carrying;

    expect(g.send({ type: 'demolish', buildingId: millId })).toEqual([]);
    expect(g.building(millId)).toBeUndefined();
    expect(g.unit(worker.id)).toBeUndefined();
    expect(populationOf(g.state, 'alice').used).toBe(population.used - 1);
    expect(g.state.ruins).toHaveLength(0);
    expect(g.state.stats.alice?.buildingsLost ?? 0).toBe(0);
    const refund = shareOf(BUILDINGS.lumbermill.cost, DEMOLITION_RULES.buildingRefund);
    const goods: ResourceCost = carried ? { [carried.resource]: carried.amount } : {};
    // (One tick of economy ran too: compare only the refunded resources.)
    for (const [id, amount] of Object.entries(refund) as [keyof ResourceCost, number][]) {
      expect(g.state.stocks.alice?.[id]).toBeGreaterThanOrEqual(
        before[id] + amount + (goods[id] ?? 0),
      );
    }
    g.step();
    expect(isWalkable(g.ctx.nav, 20, 0)).toBe(true);
  });

  it('refunds a training queue and a tower upgrade in full', () => {
    const g = game([
      { type: 'barracks', x: 20, z: 0 },
      { type: 'woodenTower', x: -20, z: 0 },
    ]);
    const [barracks, tower] = [g.firstId, g.firstId + 1];
    g.set((s) => ({
      ...s,
      training: { [barracks]: { queue: ['swordsman', 'swordsman'], startedAt: 0, readyAt: 1e6 } },
      upgrades: { [tower]: { to: 'stoneTower', startedAt: 0, readyAt: 1e6 } },
    }));
    expect(g.send({ type: 'demolish', buildingId: barracks })).toEqual([]);
    expect(g.state.training[barracks]).toBeUndefined();
    expect(g.state.stocks.alice).toEqual(
      plus(
        STOCK,
        shareOf(BUILDINGS.barracks.cost, DEMOLITION_RULES.buildingRefund),
        UNITS.swordsman.cost,
        UNITS.swordsman.cost,
      ),
    );
    const afterBarracks = g.state.stocks.alice as ResourceAmounts;
    expect(g.send({ type: 'demolish', buildingId: tower })).toEqual([]);
    expect(g.state.upgrades[tower]).toBeUndefined();
    expect(g.state.stocks.alice).toEqual(
      plus(
        0,
        afterBarracks,
        shareOf(BUILDINGS.woodenTower.cost, DEMOLITION_RULES.buildingRefund),
        BUILDINGS.stoneTower.cost,
      ),
    );
  });

  it('refunds queued research only with the last Library', () => {
    const g = game([
      { type: 'library', x: 20, z: 0 },
      { type: 'library', x: -20, z: 0 },
    ]);
    g.set((s) => ({ ...s, research: { alice: { done: [], queue: ['masonry'], readyAt: 1e6 } } }));
    expect(g.send({ type: 'demolish', buildingId: g.firstId })).toEqual([]);
    expect(g.state.research.alice?.queue).toEqual(['masonry']);
    const before = g.state.stocks.alice as ResourceAmounts;
    expect(g.send({ type: 'demolish', buildingId: g.firstId + 1 })).toEqual([]);
    expect(g.state.research.alice?.queue).toEqual([]);
    expect(g.state.stocks.alice).toEqual(
      plus(
        0,
        before,
        shareOf(BUILDINGS.library.cost, DEMOLITION_RULES.buildingRefund),
        TECHNOLOGIES.masonry.cost,
      ),
    );
  });

  it('refuses the Town Hall, others’ buildings and unknown ids', () => {
    const g = game([{ type: 'house', x: 20, z: 0 }]);
    const townHall = g.state.buildings.find((b) => b.type === 'townHall') as BuildingInstance;
    expect(g.send({ type: 'demolish', buildingId: townHall.id })).toEqual(['notDemolishable']);
    expect(g.send({ type: 'demolish', buildingId: g.firstId }, 'bob')).toEqual(['notOwner']);
    expect(g.send({ type: 'demolish', buildingId: 9999 })).toEqual(['noBuilding']);
    expect(g.building(g.firstId)).toBeDefined();
  });

  it('is deterministic: the same commands give the same state', () => {
    const run = () => {
      const g = game([{ type: 'lumbermill', x: 20, z: 0 }]);
      const siteId = g.state.nextEntityId;
      g.send({ ...place('house', -20, 0), builderIds: g.serfs().map((u) => u.id) });
      g.run(30);
      g.send({ type: 'demolish', buildingId: siteId });
      g.send({ type: 'demolish', buildingId: g.firstId });
      g.run(30);
      return g.state;
    };
    expect(JSON.stringify(run())).toBe(JSON.stringify(run()));
  });
});

/** A cost taken away (for `plus`). */
function negate(cost: ResourceCost): ResourceCost {
  return Object.fromEntries(Object.entries(cost).map(([id, n]) => [id, -n]));
}
