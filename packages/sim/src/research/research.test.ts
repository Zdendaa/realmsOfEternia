import {
  RESEARCH_RULES,
  RESOURCE_IDS,
  TECHNOLOGIES,
  type TechnologyDefinition,
  TECH_IDS,
  prerequisitesOf,
  type BuildingId,
  type ResourceAmounts,
  type SettlementLayout,
  type TechId,
  unlocksOf,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type MapDefinition } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { parseCommand, type Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { FLAT_MAP, place, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';
import { hasResearched, researchOf, researchTicks } from './research.js';

const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 200])) as ResourceAmounts;
const LAYOUT: SettlementLayout = { ...TOWN, startingSerfs: 0 };
const SPOT = { x: 0, z: 25 };

/** Alice with a finished Library at `SPOT` (unless `library` is false). */
function game({ library = true, research = [] as TechId[] } = {}) {
  const world = createWorld(FLAT_MAP, LAYOUT);
  const initial = createInitialState(world, { owner: 'alice', resources: RICH, research });
  const ctx = createSimContext(world, initial, { dev: true });
  let state: GameState = initial;
  const g = {
    get state() {
      return state;
    },
    libraryId: 0,
    step(...commands: Command[]) {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer: 'alice', command })),
      );
      state = result.state;
      return result.results.map((r) => (r.ok ? [] : r.check.issues));
    },
    run(ticks: number) {
      for (let i = 0; i < ticks; i++) g.step();
    },
    set(change: (s: GameState) => GameState) {
      state = change(state);
    },
    queue: (tech: TechId) =>
      g.step({ type: 'startResearch', buildingId: g.libraryId, tech })[0] ?? [],
    cancel: (index: number) =>
      g.step({ type: 'cancelResearch', buildingId: g.libraryId, index })[0] ?? [],
    /** Places a building of `type` and finishes it at once; returns its id (0: refused). */
    built(type: BuildingId, x: number, z: number) {
      if ((g.step(place(type, x, z))[0] ?? []).length > 0) return 0;
      const id = state.buildings.at(-1)?.id ?? 0;
      g.set((s) => ({
        ...s,
        stocks: { alice: { ...RICH } },
        construction: {},
        buildings: s.buildings.map((b) => (b.id === id ? { ...b, status: 'complete' } : b)),
      }));
      return id;
    },
    mine: () => researchOf(state.research, 'alice'),
    stock: () => state.stocks.alice as ResourceAmounts,
  };
  if (library) g.libraryId = g.built('library', SPOT.x, SPOT.z);
  return g;
}

describe('technology tree (game data)', () => {
  it('names only known technologies and has no loops', () => {
    for (const tech of TECH_IDS) {
      for (const p of prerequisitesOf(tech)) expect(TECH_IDS).toContain(p);
      // Walking the prerequisites never comes back to where it started.
      const seen = new Set<TechId>();
      const walk = (t: TechId): void => {
        expect(seen.has(t)).toBe(false);
        seen.add(t);
        prerequisitesOf(t).forEach(walk);
        seen.delete(t);
      };
      walk(tech);
    }
  });
});

describe('research', () => {
  it('is paid when queued and finishes after its research time', () => {
    const g = game();
    const before = g.stock().stone;
    expect(g.queue('masonry')).toEqual([]);
    expect(g.stock().stone).toBe(before - (TECHNOLOGIES.masonry.cost.stone ?? 0));
    expect(g.mine().queue).toEqual(['masonry']);
    g.run(researchTicks('masonry') - 2);
    expect(hasResearched(g.state.research, 'alice', 'masonry')).toBe(false);
    g.run(2);
    expect(g.mine().done).toEqual(['masonry']);
    expect(g.mine().queue).toEqual([]);
  });

  it('researches the queue one after another', () => {
    const g = game();
    g.queue('masonry');
    g.queue('engineering');
    const after = (t: TechId) => researchTicks(t);
    g.run(after('masonry'));
    expect(g.mine().done).toEqual(['masonry']);
    expect(g.mine().queue).toEqual(['engineering']);
    g.run(after('engineering'));
    expect(g.mine().done).toEqual(['masonry', 'engineering']);
  });

  it('accepts a technology whose prerequisite is queued ahead of it', () => {
    const g = game();
    expect(g.queue('ballistics')).toEqual(['needsResearch']);
    g.queue('engineering');
    expect(g.queue('ballistics')).toEqual([]);
  });

  it('refuses what is researched, queued, beyond the queue or unaffordable', () => {
    const g = game({ research: ['masonry'] });
    expect(g.queue('masonry')).toEqual(['researched']);
    g.queue('engineering');
    expect(g.queue('engineering')).toEqual(['alreadyQueued']);
    g.queue('mechanics');
    g.queue('alchemy');
    expect(RESEARCH_RULES.queueLimit).toBe(3);
    expect(g.queue('arcaneStudies')).toEqual(['researchQueueFull']);
    g.set((s) => ({ ...s, stocks: { alice: { ...RICH, gold: 0 } } }));
    g.cancel(2);
    expect(g.queue('arcaneStudies')).toEqual(['notEnoughResources']);
  });

  it('is only possible at a complete Library of ones own', () => {
    const g = game();
    const townHall = g.state.buildings.find((b) => b.type === 'townHall');
    expect(
      g.step({ type: 'startResearch', buildingId: townHall?.id ?? 0, tech: 'masonry' })[0],
    ).toEqual(['notLibrary']);
    g.set((s) => ({
      ...s,
      buildings: s.buildings.map((b) => (b.id === g.libraryId ? { ...b, ownerId: 'bob' } : b)),
    }));
    expect(g.queue('masonry')).toEqual(['notOwner']);
  });

  it('cancelling refunds it and everything queued that needed it', () => {
    const g = game();
    const start = { ...g.stock() };
    g.queue('engineering');
    g.queue('masonry');
    g.queue('ballistics');
    g.run(10);
    expect(g.cancel(0)).toEqual([]);
    // Ballistics needed Engineering: it goes too; Masonry starts from scratch.
    expect(g.mine().queue).toEqual(['masonry']);
    expect(g.stock().iron).toBe(start.iron);
    expect(g.stock().wood).toBe(start.wood);
    expect(g.mine().readyAt).toBe(g.state.tick - 1 + researchTicks('masonry'));
    expect(g.cancel(3)).toEqual(['notQueued']);
  });

  it('loses the queue (not what is done) when the Library falls', () => {
    const g = game();
    g.queue('masonry');
    g.run(researchTicks('masonry'));
    g.queue('engineering');
    const stone = g.stock().stone;
    g.set((s) => ({ ...s, buildings: s.buildings.filter((b) => b.id !== g.libraryId) }));
    g.step();
    expect(g.mine()).toMatchObject({ done: ['masonry'], queue: [] });
    expect(g.stock().stone).toBe(stone);
  });

  it('allows one Library per player, its construction site included', () => {
    const g = game();
    expect(g.step(place('library', -20, 25))[0]).toContain('limitReached');
    const fresh = game({ library: false });
    expect(fresh.step(place('library', SPOT.x, SPOT.z))[0]).toEqual([]);
    expect(fresh.step(place('library', -20, 25))[0]).toContain('limitReached');
  });

  it('parses only well-formed research commands', () => {
    expect(parseCommand({ type: 'startResearch', buildingId: 3, tech: 'masonry', x: 1 })).toEqual({
      type: 'startResearch',
      buildingId: 3,
      tech: 'masonry',
    });
    expect(parseCommand({ type: 'startResearch', buildingId: 3, tech: 'flight' })).toBeNull();
    expect(parseCommand({ type: 'cancelResearch', buildingId: 3, index: -1 })).toBeNull();
    expect(parseCommand({ type: 'cancelResearch', buildingId: 3, index: 0 })).toEqual({
      type: 'cancelResearch',
      buildingId: 3,
      index: 0,
    });
  });

  it('starts with the technologies of the options and the start slot', () => {
    const map: MapDefinition = {
      ...FLAT_MAP,
      startSlots: [{ x: 0, z: 0, quarterTurns: 0, research: ['engineering'] }],
    };
    const world = createWorld(map, LAYOUT);
    const state = createInitialState(world, { owner: 'alice', research: ['masonry'] });
    expect(researchOf(state.research, 'alice').done).toEqual(['masonry', 'engineering']);
    const bad: MapDefinition = {
      ...FLAT_MAP,
      startSlots: [{ x: 0, z: 0, quarterTurns: 0, research: ['flight'] }],
    };
    expect(() => createInitialState(createWorld(bad, LAYOUT), { owner: 'alice' })).toThrow(
      /Unknown technology "flight"/,
    );
  });

  it('is deterministic: the same commands give the same research', () => {
    const play = () => {
      const g = game();
      g.queue('engineering');
      g.queue('ballistics');
      g.run(Math.round(60 * SIMULATION_TICK_RATE));
      g.cancel(0);
      g.queue('masonry');
      g.run(Math.round(50 * SIMULATION_TICK_RATE));
      return JSON.stringify([g.state.research, g.state.stocks]);
    };
    expect(play()).toBe(play());
  });
});

describe('locks', () => {
  it('keep locked buildings from being placed until researched', () => {
    const g = game();
    expect(g.step(place('siegeWorkshop', -20, 25))[0]).toEqual(['locked']);
    g.queue('engineering');
    g.run(researchTicks('engineering'));
    expect(g.built('siegeWorkshop', -20, 25)).toBeGreaterThan(0);
  });

  it('keep stone walls from being drawn, palisades not', () => {
    const g = game();
    const line = { from: { x: -10, z: 40 }, to: { x: 10, z: 40 } };
    expect(g.step({ type: 'placeWall', building: 'stoneWall', ...line })[0]).toEqual(['locked']);
    expect(g.step({ type: 'placeWall', building: 'palisade', ...line })[0]).toEqual([]);
  });

  it('keep locked units from being trained', () => {
    const g = game({ library: false, research: ['engineering'] });
    const workshop = g.built('siegeWorkshop', -20, 25);
    const train = (unit: 'ram' | 'catapult') =>
      g.step({ type: 'trainUnit', buildingId: workshop, unit })[0];
    expect(train('ram')).toEqual([]);
    expect(train('catapult')).toEqual(['locked']);
  });

  it('keep locked tower upgrades from being started', () => {
    const g = game({ library: false, research: ['masonry'] });
    const tower = g.built('woodenTower', -20, 25);
    const upgrade = (to: BuildingId) => g.step({ type: 'upgradeTower', buildingId: tower, to })[0];
    expect(upgrade('stoneTower')).toEqual([]);
    g.set((s) => ({
      ...s,
      upgrades: {},
      buildings: s.buildings.map((b) => (b.id === tower ? { ...b, type: 'stoneTower' } : b)),
    }));
    expect(upgrade('crossbowTower')).toEqual(['locked']);
  });

  it('name only technologies that exist, and every one unlocks, improves or leads to something', () => {
    const leadsOn = new Set(TECH_IDS.flatMap((t) => prerequisitesOf(t)));
    for (const tech of TECH_IDS) {
      const { buildings, units } = unlocksOf(tech);
      const improves = (TECHNOLOGIES[tech] as TechnologyDefinition).effects ?? [];
      expect(buildings.length + units.length + improves.length > 0 || leadsOn.has(tech)).toBe(true);
    }
  });
});
