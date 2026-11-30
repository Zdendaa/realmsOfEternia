import { RESOURCE_IDS, type ResourceAmounts, type SettlementLayout } from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId, type PlayerId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { areAllies } from '../combat/hostility.js';
import type { Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { FLAT_MAP, place, RESOURCE_MAP, waveTrigger } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { eventsFor } from '../vision/events.js';
import { viewOf } from '../vision/view.js';
import { buildingSeen, isVisible, type Vision } from '../vision/vision.js';
import { createWorld } from '../world/createWorld.js';
import type { SimEvent, SimEventKind } from './types.js';

const LAYOUT: SettlementLayout = {
  buildings: [
    { building: 'townHall', x: 0, z: 0, rotation: 0 },
    { building: 'barracks', x: 16, z: 0, rotation: 0 },
  ],
  paths: [],
  pathWidth: 2,
  ground: { square: [], mainPaths: [] },
  props: { around: [], models: [], perBuilding: { min: 0, max: 0 } },
  startingSerfs: 3,
};
const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 200])) as ResourceAmounts;
const world = createWorld(FLAT_MAP, LAYOUT);

const seconds = (s: number) => Math.round(s * SIMULATION_TICK_RATE);

type Kind<K extends SimEventKind> = Extract<SimEvent, { kind: K }>;

function game(on = world) {
  const initial = createInitialState(on, { owner: 'alice', players: ['bob'], resources: RICH });
  const ctx = createSimContext(on, initial, { dev: true, visions: ['alice', 'bob'] });
  let state: GameState = initial;
  const log: SimEvent[] = [];
  /** Called after every tick with the state before it. */
  const watchers: ((before: GameState, after: GameState, events: SimEvent[]) => void)[] = [];
  const g = {
    ctx,
    log,
    watchers,
    get state() {
      return state;
    },
    vision(player: PlayerId) {
      return ctx.visions.get(player) as Vision;
    },
    step(issuer: PlayerId = 'alice', ...commands: Command[]) {
      const before = state;
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer, command })),
      );
      state = result.state;
      log.push(...result.events);
      for (const watch of watchers) watch(before, state, result.events);
      for (const r of result.results) expect(r.ok, JSON.stringify(r)).toBe(true);
      return result.events;
    },
    run(s: number) {
      for (let i = 0; i < seconds(s); i++) g.step();
    },
    spawn(
      owner: PlayerId,
      unit: Extract<Command, { type: 'debugSpawn' }>['unit'],
      x: number,
      z: number,
      count = 1,
    ) {
      const first = state.nextEntityId;
      g.step('alice', { type: 'debugSpawn', unit, count, x, z, owner });
      return Array.from({ length: count }, (_, i) => first + i);
    },
    of<K extends SimEventKind>(kind: K) {
      return log.filter((e): e is Kind<K> => e.kind === kind);
    },
  };
  return g;
}

/** Every drop in health and every new damage of a building comes with a hit (or a death). */
function expectHitsToExplainDamage(g: ReturnType<typeof game>) {
  g.watchers.push((before, after, events) => {
    const hit = new Set(events.flatMap((e) => (e.kind === 'hit' ? [e.targetId] : [])));
    const earlier = new Map(before.units.map((u) => [u.id, u]));
    for (const unit of after.units) {
      const was = earlier.get(unit.id);
      if (was && unit.health < was.health && was.diedAt === null) {
        // A worker lost with its building takes no blow of its own.
        if (unit.type !== 'worker' || unit.diedAt === null) expect(hit.has(unit.id)).toBe(true);
      }
    }
    for (const [id, damage] of Object.entries(after.buildingDamage)) {
      if (damage > (before.buildingDamage[Number(id)] ?? 0)) {
        expect(hit.has(Number(id))).toBe(true);
      }
    }
    // One death event for each unit that died on this tick, and no other.
    const died = after.units.filter((u) => u.diedAt === before.tick).map((u) => u.id);
    const told = events.flatMap((e) => (e.kind === 'death' ? [e.unitId] : []));
    expect(told.sort()).toEqual(died.sort());
  });
}

/** A fight with every kind of damage: blades, arrows, splash rocks, towers and fire. */
function battle(g: ReturnType<typeof game>) {
  g.step('bob', { type: 'debugFort', x: 60, z: 40, owner: 'bob' });
  const swords = g.spawn('alice', 'swordsman', -20, 30, 8);
  const rocks = g.spawn('alice', 'catapult', 20, 40, 2);
  const archers = g.spawn('bob', 'archer', 30, 40, 8);
  const hero = g.spawn('alice', 'archmage', 20, 36);
  g.step('alice', {
    type: 'attackMove',
    unitIds: [...swords, ...rocks, ...hero],
    x: 60,
    z: 40,
  });
  g.step('bob', { type: 'moveUnits', unitIds: archers, x: -30, z: 45 });
  return { swords, rocks, archers, hero };
}

describe('simulation events', () => {
  it('explain all damage and report every death once, through a whole battle', () => {
    const g = game();
    expectHitsToExplainDamage(g);
    battle(g);
    g.run(90);
    expect(g.of('death').length).toBeGreaterThan(0);
    const sources = new Set(g.of('hit').map((e) => e.source));
    expect(sources).toContain('blade');
    expect(sources).toContain('arrow');
    expect(sources).toContain('rock');
    expect(g.of('shot').length).toBeGreaterThan(0);
    expect(g.of('impact').some((e) => e.weapon === 'rock')).toBe(true);
  });

  it('are the same on every run and leave the state as it would be', () => {
    const play = () => {
      const g = game();
      battle(g);
      g.run(30);
      return g;
    };
    const first = play();
    const second = play();
    expect(first.log.length).toBeGreaterThan(50);
    expect(second.log).toEqual(first.log);
    expect(second.state).toEqual(first.state);
    expect(Object.keys(first.state)).not.toContain('events');
  });

  it('follow a building from site to finished, and a unit out of training', () => {
    const g = game();
    const serfs = g.state.units.filter((u) => u.type === 'serf').map((u) => u.id);
    const siteId = g.state.nextEntityId;
    const placed = g.step('alice', place('house', -14, 6));
    expect(placed.filter((e) => e.kind === 'siteStarted')).toMatchObject([
      { buildingId: siteId, buildingType: 'house', ownerId: 'alice' },
    ]);
    g.step('alice', { type: 'assignBuilders', unitIds: serfs, siteId });
    g.step('alice', { type: 'trainUnit', buildingId: 2, unit: 'swordsman' });
    g.run(90);
    expect(g.of('siteStarted')).toHaveLength(1);
    expect(g.of('built')).toMatchObject([{ buildingId: siteId }]);
    expect(g.of('trained')).toMatchObject([{ unitType: 'swordsman', ownerId: 'alice' }]);
  });

  it('report a falling building, its worker included, and the game decided', () => {
    const g = game();
    expectHitsToExplainDamage(g);
    const rams = g.spawn('bob', 'ram', 16, 8, 6);
    g.step('bob', { type: 'attack', unitIds: rams, targetId: 2 });
    g.run(60);
    expect(g.of('destroyed')).toMatchObject([
      { buildingId: 2, buildingType: 'barracks', material: 'wood' },
    ]);
    g.step('bob', { type: 'attackMove', unitIds: rams, x: 0, z: 0 });
    g.run(180);
    expect(g.of('destroyed').map((e) => e.buildingId)).toContain(1);
    expect(g.of('decided')).toContainEqual({ kind: 'decided', ownerId: 'alice', result: 'lost' });
    expect(g.of('decided').filter((e) => e.ownerId === 'alice')).toHaveLength(1);
  });

  it('report finished research and a finished tower upgrade', () => {
    const withLibrary: SettlementLayout = {
      ...LAYOUT,
      buildings: [...LAYOUT.buildings, { building: 'library', x: -16, z: 0, rotation: 0 }],
    };
    const g = game(createWorld(FLAT_MAP, withLibrary));
    g.step('alice', { type: 'debugFort', x: -40, z: -30 });
    g.step('alice', { type: 'startResearch', buildingId: 3, tech: 'masonry' });
    g.run(150);
    expect(g.of('researched')).toEqual([{ kind: 'researched', tech: 'masonry', ownerId: 'alice' }]);
    const tower = g.state.buildings.find((b) => b.type === 'woodenTower');
    if (!tower) throw new Error('the fort has a wooden tower');
    g.step('alice', { type: 'upgradeTower', buildingId: tower.id, to: 'stoneTower' });
    g.run(60);
    expect(g.of('upgraded')).toMatchObject([{ buildingId: tower.id, buildingType: 'stoneTower' }]);
    // The dev fort is raised complete: no site, nothing "built".
    expect(g.of('built')).toEqual([]);
  });

  it('report each felled tree once', () => {
    const g = game(createWorld(RESOURCE_MAP, LAYOUT));
    const serfs = g.state.units.filter((u) => u.type === 'serf').map((u) => u.id);
    const trees = g.ctx.world.decorations.filter((d) => d.kind === 'tree');
    const nearest = trees.sort((a, b) => a.x ** 2 + a.z ** 2 - (b.x ** 2 + b.z ** 2))[0];
    g.step('alice', { type: 'gather', unitIds: serfs, nodeId: nearest?.id as number });
    g.run(180);
    const felled = g.of('nodeDepleted').map((e) => e.nodeId);
    const gone = Object.entries(g.state.resourceNodes)
      .filter(([, amount]) => amount === 0)
      .map(([id]) => Number(id));
    expect(felled.length).toBeGreaterThan(0);
    expect(felled.sort()).toEqual(gone.sort());
  });

  it('report a hero’s casts, levels, fall and return', () => {
    const g = game();
    const [hero] = g.spawn('alice', 'commander', 0, 20);
    const levelled = g.step('alice', {
      type: 'debugExperience',
      unitIds: [hero as EntityId],
      amount: 300,
    });
    expect(levelled.filter((e) => e.kind === 'levelUp')).toMatchObject([
      { unitId: hero, hero: 'commander', level: 3 },
    ]);
    g.step('alice', { type: 'useAbility', unitId: hero as EntityId, ability: 'rally' });
    g.run(3);
    expect(g.of('cast')).toMatchObject([{ casterId: hero, ability: 'rally' }]);
    const enemies = g.spawn('bob', 'swordsman', 0, 24, 8);
    g.run(30);
    expect(g.of('heroFell')).toMatchObject([{ unitId: hero }]);
    // The enemies leave; a serf stands by the grave until the hero rises.
    g.step('bob', { type: 'moveUnits', unitIds: enemies, x: 60, z: 60 });
    const serf = g.state.units.find((u) => u.type === 'serf');
    g.run(20);
    g.step('alice', { type: 'revive', unitIds: [serf?.id as EntityId], graveId: hero as EntityId });
    g.run(60);
    expect(g.of('heroRevived')).toMatchObject([{ unitId: hero }]);
  });

  it('report a mission’s wave once, as it sets out', () => {
    const map = {
      ...FLAT_MAP,
      mission: {
        triggers: [
          waveTrigger('first', 2, { x: 50, z: 50 }, [{ unit: 'skeletonMinion', count: 2 }]),
        ],
        objectives: [],
      },
    };
    const g = game(createWorld(map, LAYOUT));
    g.run(10);
    expect(g.of('wave')).toEqual([{ kind: 'wave', triggerId: 'first' }]);
  });
});

describe('events through the fog (anti-cheat)', () => {
  /** What `viewOf` and the vision say `player` can perceive: a second, separate check. */
  function expectPerceivable(g: ReturnType<typeof game>, player: PlayerId, event: SimEvent) {
    const vision = g.vision(player);
    const mine = (owner: PlayerId | null) => areAllies(g.state.teams, player, owner);
    const where = JSON.stringify(event);
    switch (event.kind) {
      case 'hit': {
        if (mine(event.targetOwner)) return;
        if (event.target === 'unit') {
          const view = viewOf(world, g.state, vision);
          expect(
            view.units.some((u) => u.id === event.targetId),
            where,
          ).toBe(true);
        } else {
          const building = [...g.state.buildings, ...g.state.ruins].find(
            (b) => b.id === event.targetId,
          );
          expect(building && buildingSeen(vision, { ...building, status: 'complete' }), where).toBe(
            true,
          );
        }
        return;
      }
      case 'shot':
      case 'impact':
        if (!mine(event.attackerOwner))
          expect(isVisible(vision, event.x, event.z), where).toBe(true);
        return;
      case 'death':
      case 'cast':
      case 'levelUp':
      case 'heroFell':
      case 'heroRevived':
        if (!mine(event.ownerId)) expect(isVisible(vision, event.x, event.z), where).toBe(true);
        return;
      case 'siteStarted':
      case 'built':
      case 'upgraded':
      case 'destroyed': {
        if (mine(event.ownerId)) return;
        const building = [...g.state.buildings, ...g.state.ruins].find(
          (b) => b.id === event.buildingId,
        );
        expect(building && buildingSeen(vision, { ...building, status: 'complete' }), where).toBe(
          true,
        );
        return;
      }
      case 'nodeDepleted':
        expect(isVisible(vision, event.x, event.z), where).toBe(true);
        return;
      case 'trained':
      case 'researched':
      case 'decided':
        expect(event.ownerId, where).toBe(player);
        return;
      case 'wave':
        return;
    }
  }

  it('never carry anything a player can’t perceive, on any tick of a moving battle', () => {
    const g = game();
    let passed = 0;
    let withheld = 0;
    g.watchers.push((_before, after, events) => {
      for (const player of ['alice', 'bob'] as const) {
        const heard = eventsFor(after, g.vision(player), events);
        for (const event of heard) expectPerceivable(g, player, event);
        passed += heard.length;
        withheld += events.length - heard.length;
        // Whatever befalls one's own units is always told.
        for (const event of events) {
          if (event.kind === 'death' && event.ownerId === player) expect(heard).toContain(event);
          if (event.kind === 'hit' && event.targetOwner === player) expect(heard).toContain(event);
        }
      }
    });
    battle(g);
    g.run(90);
    expect(passed).toBeGreaterThan(0);
    expect(withheld).toBeGreaterThan(0);
  });

  it('keep a fight far out of sight from the other player entirely', () => {
    const g = game();
    const red = g.spawn('bob', 'swordsman', -50, -50, 3);
    const grey = g.spawn('monsters', 'skeletonWarrior', -50, -46, 3);
    const heard: SimEvent[] = [];
    let happened = 0;
    g.watchers.push((_before, after, events) => {
      happened += events.length;
      heard.push(...eventsFor(after, g.vision('alice'), events));
    });
    g.step('bob', { type: 'attack', unitIds: red, targetId: grey[0] as EntityId });
    g.run(40);
    expect(happened).toBeGreaterThan(10);
    expect(heard).toEqual([]);
  });

  it('don’t tell a shooter what its splash hit in the fog', () => {
    const g = game();
    const hit: SimEvent = {
      kind: 'hit',
      targetId: 999,
      target: 'unit',
      x: -55,
      z: -55,
      targetOwner: 'bob',
      attackerOwner: 'alice',
      source: 'rock',
      material: 'armor',
    };
    g.step();
    expect(eventsFor(g.state, g.vision('alice'), [hit])).toEqual([]);
    expect(eventsFor(g.state, g.vision('bob'), [hit])).toEqual([hit]);
  });
});
