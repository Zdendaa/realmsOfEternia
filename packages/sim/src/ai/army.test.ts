import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  AI_RULES,
  BUILDINGS,
  RESOURCE_IDS,
  SKIRMISH_MAP,
  towerOf,
  type AiDifficultyId,
  type AiPersonalityId,
  type BuildingId,
  type ResourceAmounts,
  type TechId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type Vec2 } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { createSimContext } from '../context/simContext.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import { isAlive } from '../state/units.js';
import { stepGame } from '../tick/stepGame.js';
import { aiKnowledge } from './knowledge.js';
import { observe } from './memory.js';
import { marchLegs } from './route.js';
import type { AiMission, AiState } from './state.js';
import { totalStrength } from './strength.js';
import { army, play, setupOf, type Play } from '../test/aiMatch.js';
import { UNLOCKS } from '../test/fixtures.js';
import { rallyPoint } from './targets.js';
import { FLIER } from '../test/standInFlier.js';

// Whole matches are played headless here.
vi.setConfig({ testTimeout: 120_000 });

const seconds = (s: number) => Math.round(s * SIMULATION_TICK_RATE);
const minutes = (m: number) => seconds(m * 60);
const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 500])) as ResourceAmounts;

/** `ids` as an expedition already marching on `target`. */
const marching = (match: Play, ids: number[], target: Vec2): AiMission => ({
  kind: 'raid',
  stage: 'march',
  target,
  legs: [target],
  deposit: null,
  shrine: null,
  units: ids,
  strength: totalStrength(match.state.units.filter((u) => ids.includes(u.id))),
  hop: target,
  stageAt: match.state.tick,
  hopAt: match.state.tick,
  focus: null,
  storm: null,
});

/** One computer player of `difficulty` with a marching army out in the open. */
function expedition(difficulty: AiDifficultyId) {
  const match = play(setupOf([[difficulty, 'balanced']]));
  const at = { x: 40, z: -40 };
  const ids = match.add('ai-1', 'swordsman', 6, at);
  const ai = match.state.ai['ai-1'] as AiState;
  match.remember('ai-1', {
    army: { ...ai.army, mission: marching(match, ids, { x: -60, z: -40 }) },
  });
  return { match, at, ids };
}

describe('defending the base', () => {
  it('sends the soldiers at home against attackers', () => {
    const match = play(setupOf([['normal', 'balanced']]));
    const hall = match.hall('ai-1');
    const own = match.add('ai-1', 'swordsman', 8, rallyPoint(hall));
    const raiders = match.add('human', 'spearman', 4, { x: hall.x - 12, z: hall.z + 4 });
    match.run(seconds(60), (s) => !s.units.some((u) => raiders.includes(u.id) && isAlive(u)));
    expect(match.state.units.some((u) => raiders.includes(u.id) && isAlive(u))).toBe(false);
    expect(
      match.given.some(
        (g) => g.command.type === 'attackMove' && g.command.unitIds.some((id) => own.includes(id)),
      ),
    ).toBe(true);
    expect(match.refused).toEqual([]);
  });

  it('leaves alone the monsters that only guard a deposit', () => {
    const match = play(setupOf([['normal', 'balanced']]));
    const deposit = match.world.deposits[2];
    if (!deposit) throw new Error('no deposit');
    // A building of its own right by the camp.
    const outpost: BuildingInstance = {
      id: 5000,
      type: 'house',
      x: deposit.x - 16,
      z: deposit.z,
      rotation: 0,
      ownerId: 'ai-1',
      status: 'complete',
    };
    match.state = { ...match.state, buildings: [...match.state.buildings, outpost] };
    match.run(seconds(10));
    expect(match.state.ai['ai-1']?.army.defending).toBe(false);
  });
});

describe('an attack on the base while the army is out', () => {
  /** A computer player of `personality` with its army out and attackers at its village. */
  function raided(
    personality: AiPersonalityId,
    attackers: number,
    options: { homeGuard?: number; hallDamage?: number; atMinute?: number } = {},
  ) {
    const match = play(setupOf([['normal', personality]]));
    if (options.atMinute) match.state = { ...match.state, tick: minutes(options.atMinute) };
    const hall = match.hall('ai-1');
    // Only the soldiers this places: the heroes are away with the army.
    match.state = { ...match.state, units: match.state.units.filter((u) => !u.hero) };
    const ids = match.add('ai-1', 'swordsman', 6, { x: 40, z: -40 });
    const ai = match.state.ai['ai-1'] as AiState;
    match.remember('ai-1', {
      army: { ...ai.army, mission: marching(match, ids, { x: -60, z: -40 }) },
    });
    if (options.homeGuard) match.add('ai-1', 'swordsman', options.homeGuard, rallyPoint(hall));
    if (options.hallDamage) {
      match.state = { ...match.state, buildingDamage: { [hall.id]: options.hallDamage } };
    }
    match.add('human', 'spearman', attackers, { x: hall.x - 9, z: hall.z + 3 });
    match.run(seconds(3));
    return match.state.ai['ai-1']?.army.mission === null ? 'recalled' : 'stays out';
  }

  it('brings a Defensive army home at once, even with the base well held', () => {
    expect(raided('defensive', 3, { homeGuard: 12 })).toBe('recalled');
  });

  it('does not bring even a Defensive army home for a lone scout', () => {
    expect(raided('defensive', 1, { homeGuard: 4 })).toBe('stays out');
  });

  it('brings a Balanced army home only when the guard at home is not enough', () => {
    expect(raided('balanced', 3, { homeGuard: 12 })).toBe('stays out');
    expect(raided('balanced', 5, { homeGuard: 1 })).toBe('recalled');
  });

  it('keeps to Defensive recalling in the endgame, and holds the others out', () => {
    const atMinute = AI_RULES.endgameMinutes + 5;
    expect(raided('defensive', 3, { homeGuard: 12, atMinute })).toBe('recalled');
    expect(raided('balanced', 5, { homeGuard: 1, atMinute })).toBe('stays out');
  });

  it('lets an Aggressive army fight on until the Town Hall is nearly lost', () => {
    expect(raided('aggressive', 8)).toBe('stays out');
    const health = BUILDINGS.townHall.health;
    expect(raided('aggressive', 8, { hallDamage: health * 0.6 })).toBe('recalled');
  });
});

describe('an army on the march', () => {
  it('retreats on Normal when badly outmatched', () => {
    const { match, at } = expedition('normal');
    match.add('human', 'swordsman', 16, { x: at.x - 11, z: at.z });
    match.run(seconds(3));
    expect(match.state.ai['ai-1']?.army.mission?.stage).toBe('retreat');
    expect(match.given.some((g) => g.command.type === 'moveUnits')).toBe(true);
    expect(match.refused).toEqual([]);
  });

  it('fights on to the end on Easy', () => {
    const { match, at } = expedition('easy');
    match.add('human', 'swordsman', 16, { x: at.x - 11, z: at.z });
    match.run(seconds(6));
    expect(match.state.ai['ai-1']?.army.mission?.stage).toBe('march');
    expect(match.given.some((g) => g.command.type === 'moveUnits')).toBe(false);
  });

  it('turns everyone on one enemy on Hard, once per enemy', () => {
    const { match, at } = expedition('hard');
    match.add('human', 'spearman', 3, { x: at.x - 8, z: at.z });
    match.run(seconds(12));
    const focused = match.given.filter((g) => g.command.type === 'attack');
    expect(focused.length).toBeGreaterThan(0);
    const targets = focused.map((g) => (g.command.type === 'attack' ? g.command.targetId : 0));
    expect(new Set(targets).size).toBe(targets.length);
  });

  it('never gives a fighting unit a new march order', () => {
    const { match, at } = expedition('normal');
    match.add('human', 'swordsman', 4, { x: at.x - 6, z: at.z });
    for (let i = 0; i < seconds(15); i++) {
      const busy = new Set(
        match.state.units.filter((u) => u.combat?.targetId != null).map((u) => u.id),
      );
      const before = match.given.length;
      match.run(1);
      for (const { command } of match.given.slice(before)) {
        if (command.type !== 'attackMove') continue;
        expect(command.unitIds.filter((id) => busy.has(id))).toEqual([]);
      }
    }
  });
});

describe('against walls', () => {
  it('breaks its way into a fortified base with siege engines', () => {
    const match = play(setupOf([['normal', 'balanced']]), { dev: true });
    const at = { x: -30, z: 30 };
    // The dev fort for the human: stone walls, a gate, four towers and a house.
    const fort = stepGame(match.ctx, match.state, [
      { issuer: 'human', command: { type: 'debugFort', ...at } },
    ]).state;
    const raised = fort.buildings.filter(
      (b) => b.ownerId === 'human' && !match.state.buildings.some((o) => o.id === b.id),
    );
    match.state = fort;
    const house = raised.find((b) => b.type === 'house');
    const towers = raised.filter((b) => towerOf(b.type));
    expect(towers.length).toBeGreaterThan(0);
    if (!house) throw new Error('the fort has no house');

    const from = { x: at.x + 28, z: at.z + 28 };
    const ids = (
      [
        ['swordsman', 12],
        ['spearman', 6],
        ['archer', 8],
        ['ram', 2],
        ['catapult', 2],
      ] as const
    ).flatMap(([kind, count], i) =>
      match.add('ai-1', kind, count, { x: from.x + i * 7, z: from.z }),
    );
    const ai = match.state.ai['ai-1'] as AiState;
    match.remember('ai-1', {
      sightings: [{ id: house.id, owner: 'human', type: 'house', x: house.x, z: house.z }],
      army: { ...ai.army, mission: marching(match, ids, { x: house.x, z: house.z }) },
    });
    const standing = (s: GameState, id: number) => s.buildings.some((b) => b.id === id);
    match.run(minutes(3), (s) => !standing(s, house.id));
    expect(standing(match.state, house.id)).toBe(false);
    // And its siege engines broke towers on the way.
    expect(towers.filter((t) => standing(match.state, t.id)).length).toBeLessThan(towers.length);
    expect(match.refused).toEqual([]);
  });
});

describe('training', () => {
  /** A rich computer player with a barracks, a range and a workshop already standing. */
  function trainer(personality: AiPersonalityId, research: readonly TechId[] = UNLOCKS) {
    // Siege engines and tower upgrades are researched first: by default they already are.
    const match = play(setupOf([['normal', personality]]), { research });
    const hall = match.hall('ai-1');
    const buildings = (['barracks', 'archeryRange', 'siegeWorkshop'] as BuildingId[]).map(
      (type, i): BuildingInstance => ({
        id: 6000 + i,
        type,
        x: hall.x - 20,
        z: hall.z - 14 + i * 12,
        rotation: 0,
        ownerId: 'ai-1',
        status: 'complete',
      }),
    );
    match.state = {
      ...match.state,
      buildings: [...match.state.buildings, ...buildings],
      stocks: { ...match.state.stocks, 'ai-1': RICH },
    };
    return match;
  }
  const trained = (match: Play) =>
    match.given.flatMap((g) => (g.command.type === 'trainUnit' ? [g.command.unit] : []));

  it('trains all its kinds, in about its shares', () => {
    const match = trainer('balanced');
    match.run(minutes(3));
    const kinds = trained(match);
    for (const kind of ['swordsman', 'spearman', 'archer'] as const) {
      expect(kinds.filter((k) => k === kind).length, kind).toBeGreaterThanOrEqual(2);
    }
    expect(match.refused).toEqual([]);
  });

  it('builds siege engines only once it knows of an enemy base', () => {
    const quiet = trainer('balanced');
    quiet.run(minutes(2));
    expect(trained(quiet).filter((k) => k === 'ram' || k === 'catapult')).toEqual([]);
    const aware = trainer('balanced');
    const enemy = aware.hall('human');
    aware.remember('ai-1', {
      sightings: [{ id: enemy.id, owner: 'human', type: 'townHall', x: enemy.x, z: enemy.z }],
    });
    aware.run(minutes(3));
    expect(trained(aware)).toContain('ram');
    const siege = army(aware.state, 'ai-1').filter((u) => u.type === 'ram');
    expect(siege.length).toBeLessThanOrEqual(AI_PERSONALITIES.balanced.siege.siegeRam);
  });

  it('keeps no more soldiers than its difficulty allows', () => {
    const match = trainer('balanced');
    match.add('ai-1', 'archer', AI_DIFFICULTIES.normal.maxSoldiers, rallyPoint(match.hall('ai-1')));
    // At its very next decision (later, some may have fallen and made room).
    expect(match.ordersOf('ai-1').filter((c) => c.command.type === 'trainUnit')).toEqual([]);
  });

  it('trains no siege engines and upgrades no towers before researching them', () => {
    const match = trainer('defensive', []);
    const hall = match.hall('ai-1');
    const enemy = match.hall('human');
    match.remember('ai-1', {
      sightings: [{ id: enemy.id, owner: 'human', type: 'townHall', x: enemy.x, z: enemy.z }],
    });
    const tower: BuildingInstance = {
      id: 6100,
      type: 'woodenTower',
      x: hall.x - 26,
      z: hall.z - 26,
      rotation: 0,
      ownerId: 'ai-1',
      status: 'complete',
    };
    match.state = { ...match.state, buildings: [...match.state.buildings, tower] };
    match.run(minutes(3));
    expect(trained(match).filter((k) => k === 'ram' || k === 'catapult')).toEqual([]);
    expect(match.given.some((g) => g.command.type === 'upgradeTower')).toBe(false);
    expect(match.refused).toEqual([]);
  });

  it('upgrades its towers when it is the defensive kind', () => {
    const match = trainer('defensive');
    const hall = match.hall('ai-1');
    const tower: BuildingInstance = {
      id: 6100,
      type: 'woodenTower',
      x: hall.x - 26,
      z: hall.z - 26,
      rotation: 0,
      ownerId: 'ai-1',
      status: 'complete',
    };
    match.state = { ...match.state, buildings: [...match.state.buildings, tower] };
    match.run(minutes(2));
    expect(match.given.some((g) => g.command.type === 'upgradeTower')).toBe(true);
    expect(match.refused).toEqual([]);
  });
});

describe('what it knows of the enemy', () => {
  it('learns a building only by seeing it, and forgets it once seen gone', () => {
    const match = play(setupOf([['normal', 'balanced']]));
    const blank = match.state.ai['ai-1'] as AiState;
    const look = (ai: AiState) => observe(ai, aiKnowledge(match.ctx, match.state, 'ai-1'));
    expect(look(blank).sightings).toEqual([]);
    const enemy = match.hall('human');
    const [spy] = match.add('ai-1', 'archer', 1, { x: enemy.x + 9, z: enemy.z });
    const seen = look(blank);
    expect(seen.sightings.some((s) => s.id === enemy.id)).toBe(true);
    // Out of sight it remembers; back in sight with the building gone, it forgets.
    const withSpy = match.state;
    match.state = { ...withSpy, units: withSpy.units.filter((u) => u.id !== spy) };
    expect(look(seen).sightings).toEqual(seen.sightings);
    match.state = { ...withSpy, buildings: withSpy.buildings.filter((b) => b.id !== enemy.id) };
    expect(look(seen).sightings.some((s) => s.id === enemy.id)).toBe(false);
  });

  it('forgets a defeated player', () => {
    const match = play(setupOf([['normal', 'balanced']]));
    const blank = match.state.ai['ai-1'] as AiState;
    const known: AiState = {
      ...blank,
      sightings: [{ id: 1, owner: 'human', type: 'townHall', x: -100, z: -100 }],
    };
    match.state = { ...match.state, outcome: { human: { result: 'lost', at: 0 } } };
    expect(observe(known, aiKnowledge(match.ctx, match.state, 'ai-1')).sightings).toEqual([]);
  });

  it('marches between corners clear of every deposit and the middle', () => {
    const match = play(setupOf([['normal', 'balanced']]));
    const slots = SKIRMISH_MAP.startSlots;
    /** How close the straight way from a to b comes to p. */
    const clearance = (a: Vec2, b: Vec2, p: Vec2) => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(
        0,
        Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)),
      );
      return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
    };
    for (const from of slots) {
      for (const to of slots) {
        if (from === to) continue;
        const start = rallyPoint(from);
        const points = [start, ...marchLegs(start, to, SKIRMISH_MAP.size)];
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1] as Vec2;
          const b = points[i] as Vec2;
          for (const hazard of [...match.world.deposits.slice(0, 8), { x: 0, z: 0 }]) {
            expect(clearance(a, b, hazard)).toBeGreaterThan(AI_RULES.campRadius + 5);
          }
        }
      }
    }
  });
});

describe('a whole match', () => {
  const match = play(
    setupOf([
      ['normal', 'balanced'],
      ['normal', 'aggressive'],
      ['normal', 'defensive'],
    ]),
  );
  const AI = ['ai-1', 'ai-2', 'ai-3'] as const;
  /** The tick each one's first attack on a player set out. */
  const firstRaid: Partial<Record<(typeof AI)[number], number>> = {};
  for (let i = 0; i < minutes(20); i++) {
    match.run(1);
    for (const player of AI) {
      if ((match.state.ai[player]?.army.raids ?? 0) > 0) firstRaid[player] ??= match.state.tick;
    }
  }

  it('clears camps and builds mines on its own', () => {
    for (const player of AI) {
      const cleared = Object.values(match.state.ai[player]?.deposits ?? {});
      expect(cleared, player).toContain('clear');
      expect(
        match.given.some(
          (g) =>
            g.player === player &&
            g.command.type === 'placeBuilding' &&
            g.command.building.endsWith('Mine'),
        ),
        player,
      ).toBe(true);
    }
  });

  it('sends no attack on a player before its time, and some after it', () => {
    AI.forEach((player) => {
      const ai = match.state.ai[player] as AiState;
      const personality = AI_PERSONALITIES[ai.personality];
      // The difficulty's time as its personality stretches it, give or take a minute.
      const due = Math.max(
        AI_DIFFICULTIES.normal.firstAttackSeconds * personality.attackTimeScale,
        personality.attackNotBeforeSeconds,
      );
      expect(firstRaid[player] ?? Infinity, player).toBeGreaterThanOrEqual(seconds(due - 60));
    });
    expect(Object.keys(firstRaid).length).toBeGreaterThan(0);
  });

  it('gives no command the rules refuse', () => {
    expect(match.refused).toEqual([]);
  });

  it('leaves no monsters mistaken for players', () => {
    for (const player of AI) {
      expect(match.state.ai[player]?.sightings.every((s) => s.owner !== MONSTER_PLAYER)).toBe(true);
    }
  });
});

describe('determinism with armies', () => {
  it('goes on the same way after a restart in the middle of a war', () => {
    const setup = setupOf([
      ['hard', 'balanced'],
      ['hard', 'aggressive'],
      ['hard', 'defensive'],
    ]);
    const warm = play(setup);
    const marchingNow = (s: GameState) =>
      s.tick >= minutes(12) && Object.values(s.ai).some((ai) => ai.army.mission?.stage === 'march');
    warm.run(minutes(20), marchingNow);
    expect(marchingNow(warm.state)).toBe(true);
    // A new context and a state that went through JSON, as after loading a save.
    const cold = play(setup);
    cold.state = JSON.parse(JSON.stringify(warm.state)) as GameState;
    const restarted = createSimContext(cold.world, cold.state);
    let state = cold.state;
    const orders: unknown[] = [];
    const from = warm.given.length;
    for (let i = 0; i < minutes(4); i++) {
      const result = stepGame(restarted, state);
      orders.push(...result.ai.map((c) => [state.tick, c.issuer, c.command]));
      state = result.state;
    }
    warm.run(minutes(4));
    expect(orders).toEqual(warm.given.slice(from).map((g) => [g.tick, g.player, g.command]));
    expect(JSON.stringify(state)).toBe(JSON.stringify(warm.state));
  });
});

describe('against a player who does nothing', () => {
  it('a Hard computer player finds the Town Hall and wins', () => {
    const match = play(setupOf([['hard', 'aggressive']], 11));
    match.run(minutes(35), (s) => s.outcome.human !== undefined);
    expect(match.state.outcome.human?.result).toBe('lost');
    expect(match.state.outcome['ai-1']?.result).toBe('won');
    expect(match.refused).toEqual([]);
  });
});

describe('against fliers', () => {
  it('never orders melee units to focus a flier, and focuses only with those that can hit it', () => {
    const { match, at, ids } = expedition('hard');
    const archers = match.add('ai-1', 'archer', 4, { x: at.x + 2, z: at.z });
    const mission = match.state.ai['ai-1']?.army.mission as AiMission;
    const ai = match.state.ai['ai-1'] as AiState;
    match.remember('ai-1', {
      army: { ...ai.army, mission: { ...mission, units: [...ids, ...archers] } },
    });
    const fliers = match.add('human', FLIER, 3, { x: at.x - 6, z: at.z });
    match.add('human', 'swordsman', 3, { x: at.x - 9, z: at.z });
    match.run(seconds(12));
    expect(match.refused).toEqual([]);
    for (const given of match.given) {
      const command = given.command;
      if (command.type !== 'attack') continue;
      if (fliers.includes(command.targetId)) {
        // Only archers may be sent at a flier.
        expect(command.unitIds.every((id) => archers.includes(id))).toBe(true);
      }
    }
  });

  it('never focuses a flier with an army of melee units, and is not refused', () => {
    const { match, at } = expedition('hard');
    const fliers = match.add('human', FLIER, 3, { x: at.x - 6, z: at.z });
    match.run(seconds(12));
    expect(match.refused).toEqual([]);
    const aimed = match.given.flatMap((g) => (g.command.type === 'attack' ? [g.command] : []));
    expect(aimed.some((c) => fliers.includes(c.targetId))).toBe(false);
  });
});

describe('fliers in an army', () => {
  it('escort the foot soldiers instead of racing ahead of them', () => {
    const { match, at, ids } = expedition('normal');
    const wyverns = match.add('ai-1', 'wyvern', 2, { x: at.x, z: at.z + 2 });
    const ai = match.state.ai['ai-1'] as AiState;
    match.remember('ai-1', {
      army: {
        ...ai.army,
        mission: { ...(ai.army.mission as AiMission), units: [...ids, ...wyverns] },
      },
    });
    let widest = 0;
    for (let i = 0; i < seconds(25); i++) {
      match.run(1);
      const ground = match.state.units.filter((u) => ids.includes(u.id));
      const fliers = match.state.units.filter((u) => wyverns.includes(u.id));
      const centre = {
        x: ground.reduce((s, u) => s + u.x, 0) / ground.length,
        z: ground.reduce((s, u) => s + u.z, 0) / ground.length,
      };
      for (const f of fliers) widest = Math.max(widest, Math.hypot(f.x - centre.x, f.z - centre.z));
    }
    // A Wyvern covers 4 units a second against a Swordsman's 2; unescorted, 25 s is 50 apart.
    expect(widest).toBeLessThan(15);
    expect(match.refused).toEqual([]);
  });
});
