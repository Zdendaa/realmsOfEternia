import {
  AI_PERSONALITIES,
  AI_RULES,
  prerequisitesOf,
  RESOURCE_IDS,
  SKIRMISH_MAP,
  TECH_IDS,
  TECHNOLOGIES,
  type AiDifficultyId,
  type AiOverrides,
  type AiPersonalityId,
  type BuildingId,
  type ResourceAmounts,
  type TechId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type PlayerId } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import type { BuildingInstance } from '../state/gameState.js';
import { matchSetupIssue, type MatchSetup, type SeatSetup } from '../match/setup.js';
import { play, setupOf, type Play } from '../test/aiMatch.js';
import { towerPath } from './military.js';

// Whole matches are played headless here.
vi.setConfig({ testTimeout: 120_000 });

const minutes = (m: number) => m * 60 * SIMULATION_TICK_RATE;
const stockOfEach = (amount: number) =>
  Object.fromEntries(RESOURCE_IDS.map((id) => [id, amount])) as ResourceAmounts;
const RICH = stockOfEach(500);

/** `setup` with the first computer player's seat changed. */
const withSeat = (setup: MatchSetup, change: (seat: SeatSetup) => SeatSetup): MatchSetup => ({
  ...setup,
  seats: setup.seats.map((seat) => (seat.player === 'ai-1' ? change(seat) : seat)),
});

interface Options {
  difficulty?: AiDifficultyId;
  personality?: AiPersonalityId;
  overrides?: AiOverrides;
  /** Finished buildings it starts with, besides its village. */
  buildings?: readonly BuildingId[];
  stock?: ResourceAmounts;
}

const HOME = ['camps', 'attacks', 'scouting'] as const;

/** A computer player that has a finished Library (unless `buildings` says otherwise). */
function scholar({
  difficulty = 'normal',
  personality = 'balanced',
  overrides,
  buildings = ['library'],
  stock = RICH,
}: Options = {}) {
  const base = setupOf([[difficulty, personality]]);
  const match = play(
    withSeat(base, (seat) => ({
      ...seat,
      // The soldiers stay home: a camp's bounty or losses would muddy what is checked.
      controller: {
        kind: 'ai',
        difficulty,
        personality,
        overrides: { ...overrides, off: [...HOME, ...(overrides?.off ?? [])] },
      },
    })),
  );
  const hall = match.hall('ai-1');
  const standing = buildings.map((type, i): BuildingInstance => ({
    id: 6000 + i,
    type,
    x: hall.x - 22,
    z: hall.z - 16 + i * 11,
    rotation: 0,
    ownerId: 'ai-1',
    status: 'complete',
  }));
  match.state = {
    ...match.state,
    buildings: [...match.state.buildings, ...standing],
    stocks: { ...match.state.stocks, 'ai-1': stock },
  };
  // Its first soldiers, which come before any research.
  match.add('ai-1', 'archer', AI_RULES.openingArmy + 1, { x: hall.x + 8, z: hall.z + 8 });
  return match;
}

const done = (match: Play, player: PlayerId = 'ai-1') => match.state.research[player]?.done ?? [];
const ordered = (match: Play, player: PlayerId = 'ai-1') =>
  match.given.flatMap((g) =>
    g.player === player && g.command.type === 'startResearch' ? [g.command.tech] : [],
  );
const trained = (match: Play) =>
  match.given.flatMap((g) => (g.command.type === 'trainUnit' ? [g.command.unit] : []));

describe('research orders (game data)', () => {
  it('name each technology once, and all that its tower and siege engines need', () => {
    for (const personality of Object.values(AI_PERSONALITIES)) {
      expect(new Set(personality.research).size).toBe(personality.research.length);
      for (const tech of personality.research) expect(TECH_IDS).toContain(tech);
      expect((personality.buildOrder as readonly string[]).includes('library')).toBe(true);
    }
    expect(AI_PERSONALITIES.defensive.research.slice(0, 3)).toEqual([
      'masonry',
      'mechanics',
      'reinforcedMasonry1',
    ]);
  });
});

describe('researching', () => {
  const plain: AiOverrides = {
    personality: { research: ['cropRotation', 'forgedBlades2', 'sharpAxes'], buildOrder: [] },
  };

  it('follows its order, what each needs first, one at a time', () => {
    const match = scholar({ overrides: plain });
    let mostQueued = 0;
    for (let s = 0; s < 6 * 60; s++) {
      match.run(SIMULATION_TICK_RATE);
      mostQueued = Math.max(mostQueued, match.state.research['ai-1']?.queue.length ?? 0);
    }
    // Forged Blades II needs Forged Blades I and Engineering: they come before it.
    expect(ordered(match)).toEqual([
      'cropRotation',
      'forgedBlades1',
      'engineering',
      'forgedBlades2',
      'sharpAxes',
    ]);
    expect(done(match)).toEqual(ordered(match));
    expect(mostQueued).toBe(1);
    expect(match.refused).toEqual([]);
  });

  it('gets nothing for free, on Hard either: it pays each one, or waits', () => {
    const overrides: AiOverrides = {
      difficulty: { maxSoldiers: 0 },
      personality: { research: ['sharpAxes'], buildOrder: [], serfs: 0 },
      off: ['economy'],
    };
    const price = { ...stockOfEach(0), ...TECHNOLOGIES.sharpAxes.cost };
    const short = scholar({
      difficulty: 'hard',
      overrides,
      stock: { ...price, iron: price.iron - 1 },
    });
    // Without its serfs' deliveries nothing is added to the stock.
    short.state = { ...short.state, units: short.state.units.filter((u) => u.combat) };
    short.run(minutes(2));
    expect(done(short)).toEqual([]);
    expect(ordered(short)).toEqual([]);

    const exact = scholar({ difficulty: 'hard', overrides, stock: price });
    exact.state = { ...exact.state, units: exact.state.units.filter((u) => u.combat) };
    exact.run(minutes(2));
    expect(done(exact)).toEqual(['sharpAxes']);
    // (Iron: nobody mines it, while the village's woodcutter goes on bringing wood.)
    expect(exact.state.stocks['ai-1']?.iron).toBe(0);
  });

  it('saves up for it: training leaves what it needs in the stock', () => {
    // Soldiers enough, and less wood than Fletching I takes.
    const options = (off: AiOverrides['off']): Options => ({
      overrides: { personality: { research: ['fletching1'], buildOrder: [] }, off },
      buildings: ['library', 'barracks', 'archeryRange'],
      stock: { ...RICH, wood: 5 },
    });
    const saving = scholar(options(['economy']));
    saving.run(minutes(0.5));
    expect(saving.state.ai['ai-1']?.study).toEqual({ tech: 'fletching1', waiting: 'resources' });
    // Archers and spearmen take wood; swordsmen don't, and are trained meanwhile.
    expect([...new Set(trained(saving))]).toEqual(['swordsman']);
    // Without research it spends that wood on them.
    const spending = scholar(options(['economy', 'research']));
    spending.run(minutes(0.5));
    expect(trained(spending).some((kind) => kind !== 'swordsman')).toBe(true);
  });

  it('does not wait for ore it has no mine for', () => {
    const match = scholar({
      overrides: { personality: { research: ['forgedBlades1', 'cropRotation'], buildOrder: [] } },
      stock: { ...RICH, iron: 0 },
    });
    match.run(minutes(0.5));
    expect(ordered(match)).toEqual(['cropRotation']);
  });

  it('puts what its build order is waiting for ahead of its own order', () => {
    const match = scholar({
      overrides: { personality: { research: ['cropRotation'], buildOrder: ['siegeWorkshop'] } },
    });
    match.run(minutes(4));
    expect(ordered(match).slice(0, 2)).toEqual(['engineering', 'cropRotation']);
    expect(
      match.given.some(
        (g) => g.command.type === 'placeBuilding' && g.command.building === 'siegeWorkshop',
      ),
    ).toBe(true);
    expect(match.refused).toEqual([]);
  });

  it('builds the siege engines as their research arrives', () => {
    const match = scholar({
      overrides: { personality: { research: ['engineering', 'ballistics'], buildOrder: [] } },
      buildings: ['library', 'siegeWorkshop'],
    });
    const enemy = match.hall('human');
    match.remember('ai-1', {
      sightings: [{ id: enemy.id, owner: 'human', type: 'townHall', x: enemy.x, z: enemy.z }],
    });
    const first: Partial<Record<string, readonly TechId[]>> = {};
    for (let s = 0; s < 5 * 60; s++) {
      match.run(SIMULATION_TICK_RATE);
      for (const kind of trained(match)) first[kind] ??= done(match);
    }
    expect(first.ram).toContain('engineering');
    expect(first.catapult).toContain('ballistics');
    expect(match.refused).toEqual([]);
  });

  it('upgrades a tower step by step to its type, researching what each step needs', () => {
    const match = scholar({
      personality: 'defensive',
      // Nothing of its own to research: only what the tower waits for.
      overrides: { personality: { research: [], buildOrder: [], wall: null } },
      buildings: ['library', 'woodenTower', 'woodenTower'],
    });
    match.run(minutes(5));
    expect(ordered(match)).toEqual(['masonry', 'mechanics']);
    const upgrades = match.given.flatMap((g) =>
      g.command.type === 'upgradeTower' ? [g.command.to] : [],
    );
    expect(upgrades).toEqual(['stoneTower', 'crossbowTower']);
    const towers = match.state.buildings
      .filter((b) => b.id >= 6001 && b.id <= 6002)
      .map((b) => b.type)
      .sort();
    // One tower all the way (its limit); the other stays as it was.
    expect(towers).toEqual(['crossbowTower', 'woodenTower']);
    expect(match.refused).toEqual([]);
  });

  it('does not let what research is saving for hold a tower upgrade back', () => {
    const match = scholar({
      personality: 'defensive',
      overrides: {
        personality: { research: ['alchemy'], buildOrder: [], wall: null },
        off: ['economy'],
      },
      buildings: ['library', 'woodenTower'],
      // Too little wood for the Stone Tower (4) or Alchemy (6), until after the pause.
      stock: { ...RICH, wood: 0 },
    });
    match.state = {
      ...match.state,
      research: { 'ai-1': { done: ['masonry'], queue: [], readyAt: 0 } },
    };
    match.run(minutes(0.3));
    expect(match.state.ai['ai-1']?.study).toEqual({ tech: 'alchemy', waiting: 'resources' });
    expect(match.state.upgrades[6001]).toBeUndefined();
    // Enough for the tower, which leaves too little for the research.
    match.state = {
      ...match.state,
      stocks: { ...match.state.stocks, 'ai-1': { ...RICH, wood: 5 } },
    };
    match.run(SIMULATION_TICK_RATE * 3);
    expect(match.state.upgrades[6001]?.to).toBe('stoneTower');
  });

  it('knows the way from one tower to another', () => {
    expect(towerPath('woodenTower', 'fireTower')).toEqual(['stoneTower', 'fireTower']);
    expect(towerPath('stoneTower', 'stoneTower')).toBeNull();
    expect(towerPath('crossbowTower', 'magicTower')).toBeNull();
  });

  it('builds its Library only once it has a gold mine', () => {
    const overrides: AiOverrides = { personality: { buildOrder: ['library'] } };
    const libraries = (match: Play) =>
      match.given.filter(
        (g) => g.command.type === 'placeBuilding' && g.command.building === 'library',
      ).length;
    const without = scholar({ overrides, buildings: [] });
    without.run(minutes(1));
    expect(libraries(without)).toBe(0);
    const mining = scholar({ overrides, buildings: ['goldMine'] });
    mining.run(minutes(1));
    expect(libraries(mining)).toBe(1);
  });

  it('waits for its first soldiers', () => {
    const match = scholar({ overrides: { off: ['training'] } });
    expect(match.state.units.some((u) => u.ownerId === 'ai-1' && u.type === 'archer')).toBe(true);
    // (Training off: the soldiers it was given are all it has, and it doesn't wait.)
    match.run(minutes(1));
    expect(ordered(match).length).toBeGreaterThan(0);
    const without = scholar({ buildings: ['library'] });
    without.state = {
      ...without.state,
      units: without.state.units.filter((u) => u.type !== 'archer'),
    };
    without.run(SIMULATION_TICK_RATE * 20);
    expect(ordered(without)).toEqual([]);
    expect(without.state.ai['ai-1']?.study?.waiting).toBe('army');
  });

  it('researches nothing when its seat switches research off', () => {
    const match = scholar({ overrides: { off: ['research'] } });
    match.run(minutes(3));
    expect(ordered(match)).toEqual([]);
    expect(match.state.ai['ai-1']?.study).toBeNull();
  });

  it('can be given a head start by its seat', () => {
    const base = setupOf([['normal', 'balanced']]);
    const setup = withSeat(base, (seat) => ({ ...seat, research: ['masonry', 'engineering'] }));
    expect(matchSetupIssue(SKIRMISH_MAP, setup)).toBeNull();
    const match = play(setup);
    expect(done(match)).toEqual(['masonry', 'engineering']);
    expect(done(match, 'human')).toEqual([]);
    const bad = withSeat(base, (seat) => ({ ...seat, research: ['flight' as TechId] }));
    expect(matchSetupIssue(SKIRMISH_MAP, bad)).toMatch(/flight/);
  });
});

describe('the personalities’ research in a match', () => {
  const ids: readonly AiPersonalityId[] = ['balanced', 'aggressive', 'defensive'];
  const players = { balanced: 'ai-1', aggressive: 'ai-2', defensive: 'ai-3' } as const;
  // Hard computer players against one another (and a human who does nothing).
  const match = play(
    setupOf(
      ids.map((p) => ['hard', p] as const),
      11,
    ),
  );
  /** The minute each player finished each technology. */
  const at = new Map<string, number>();
  let libraryBeforeGold = false;
  for (let second = 1; second <= 27 * 60; second++) {
    match.run(SIMULATION_TICK_RATE);
    for (const id of ids) {
      const player = players[id];
      for (const tech of done(match, player)) {
        if (!at.has(`${id} ${tech}`)) at.set(`${id} ${tech}`, second / 60);
      }
      const mine = match.state.buildings.filter((b) => b.ownerId === player);
      const library = mine.some((b) => b.type === 'library' && b.status === 'construction');
      const gold = mine.some((b) => b.type === 'goldMine');
      // A site is new; a mine could have fallen since, which these three don't see.
      if (library && !gold && !at.has(`${id} library`)) libraryBeforeGold = true;
      if (library) at.set(`${id} library`, second / 60);
    }
  }
  const by = (id: AiPersonalityId, tech: TechId, minute: number) =>
    expect(at.get(`${id} ${tech}`), `${id} ${tech}`).toBeLessThanOrEqual(minute);

  it('has Balanced field catapults’ research by minute 25', () => {
    by('balanced', 'engineering', 22);
    by('balanced', 'ballistics', 25);
    by('balanced', 'forgedBlades1', 22);
  });

  it('has Aggressive better soldiers, trained faster, by minute 25', () => {
    by('aggressive', 'forgedBlades1', 22);
    by('aggressive', 'chainMail1', 23);
    by('aggressive', 'drill', 25);
  });

  it('has Defensive crossbows and sturdier walls by minute 25', () => {
    by('defensive', 'masonry', 22);
    by('defensive', 'mechanics', 24);
    by('defensive', 'reinforcedMasonry1', 26);
    const own = match.state.buildings.filter((b) => b.ownerId === players.defensive);
    expect(own.some((b) => b.type === 'crossbowTower' || b.type === 'stoneTower')).toBe(true);
  });

  it('has each pay for all it researched, through commands the rules accept', () => {
    for (const id of ids) {
      const player = players[id];
      const asked = ordered(match, player);
      for (const tech of done(match, player)) {
        expect(asked).toContain(tech);
        for (const needed of prerequisitesOf(tech)) {
          expect(asked.indexOf(needed)).toBeLessThan(asked.indexOf(tech));
        }
      }
    }
    expect(libraryBeforeGold).toBe(false);
    expect(match.refused).toEqual([]);
  });
});
