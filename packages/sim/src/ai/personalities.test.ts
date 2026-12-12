import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  AI_RULES,
  isGate,
  isWall,
  towerOf,
  type AiDifficultyId,
  type AiPersonalityId,
} from '@roe/game-data';
import { resolvePersonality } from './style.js';
import { SIMULATION_TICK_RATE, type Vec2 } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import type { BuildingInstance } from '../state/gameState.js';
import { play, setupOf, type Play } from '../test/aiMatch.js';
import type { AiMission, AiState } from './state.js';
import { totalStrength } from './strength.js';
import type { ManagerInput } from './manager.js';
import { armyCap } from './military.js';
import { wallLines, wallMiddle } from './walls.js';

// Whole matches are played headless here.
vi.setConfig({ testTimeout: 120_000 });

const minutes = (m: number) => m * 60 * SIMULATION_TICK_RATE;

describe('the personalities, side by side', () => {
  const ids: readonly AiPersonalityId[] = ['balanced', 'aggressive', 'defensive'];
  const players = { balanced: 'ai-1', aggressive: 'ai-2', defensive: 'ai-3' } as const;
  /**
   * The same Normal match on a few seeds: balanced, aggressive and defensive from three
   * corners, watched for twenty minutes. What a personality never does is checked on every
   * seed; what it does more or less of, on most of them. One seed alone was too fragile:
   * on seed 11 the Defensive one once ran so short of wood that it never drew its wall.
   */
  const SEEDS = [11, 1, 2];

  function watch(seed: number) {
    const match = play(
      setupOf(
        ids.map((p) => ['normal', p] as const),
        seed,
      ),
    );
    const started = ids.map(() => ({ towers: new Set<number>(), walls: new Set<number>() }));
    let armyAt10: number[] = [];
    for (let second = 1; second <= 20 * 60; second++) {
      match.run(SIMULATION_TICK_RATE);
      ids.forEach((id, i) => {
        for (const b of match.state.buildings) {
          if (b.ownerId !== players[id]) continue;
          if (towerOf(b.type)) started[i]?.towers.add(b.id);
          if (isWall(b.type)) started[i]?.walls.add(b.id);
        }
      });
      if (second === 600) {
        armyAt10 = ids.map(
          (id) =>
            match.state.units.filter((u) => u.ownerId === players[id] && u.combat && !u.hero)
              .length,
        );
      }
    }
    const of = (id: AiPersonalityId) => {
      const found = started[ids.indexOf(id)];
      return { towers: found?.towers.size ?? 0, walls: found?.walls.size ?? 0 };
    };
    return { seed, match, of, armyAt10 };
  }
  const watched = SEEDS.map(watch);

  /** Expects `holds` on more than half of the seeds; names them all when it doesn't. */
  const onMost = (holds: (w: (typeof watched)[number]) => boolean) => {
    const passed = watched.filter(holds).map((w) => w.seed);
    expect(passed.length, `held on seeds ${passed.join(', ') || 'none'}`).toBeGreaterThan(
      watched.length / 2,
    );
  };

  it('differ in towers: none, a few, many', () => {
    for (const { seed, of } of watched) expect(of('aggressive').towers, `seed ${seed}`).toBe(0);
    onMost(({ of }) => of('balanced').towers >= 1);
    onMost(({ of }) => of('defensive').towers >= of('balanced').towers + 2);
  });

  it('only the Defensive one walls itself in, with a gate to pass', () => {
    for (const { seed, of } of watched) {
      expect(of('balanced').walls, `seed ${seed}`).toBe(0);
      expect(of('aggressive').walls, `seed ${seed}`).toBe(0);
    }
    onMost(({ of, match }) => {
      const own = match.state.buildings.filter((b) => b.ownerId === players.defensive);
      return of('defensive').walls >= 12 && own.some((b) => isGate(b.type));
    });
  });

  it('never shuts its own units away with its wall', () => {
    const player = players.defensive;
    for (const { match } of watched) {
      const ctx = createSimContext(match.world, match.state);
      const regions = ctx.regions(player);
      for (const unit of match.state.units) {
        if (unit.ownerId !== player || unit.type !== 'serf') continue;
        const col = Math.floor(unit.x - ctx.nav.originX);
        const row = Math.floor(unit.z - ctx.nav.originZ);
        const region = regions.of[row * ctx.nav.cols + col];
        // A serf on a blocked cell (stepping off a new site) has no region.
        if (region !== 0) expect(region).toBe(regions.main);
      }
    }
  });

  it('has the Aggressive one raise the biggest early army', () => {
    onMost(({ armyAt10: [balanced = 0, aggressive = 0, defensive = 0] }) => {
      return aggressive >= balanced && aggressive > defensive;
    });
  });

  it('gives no command the rules refuse', () => {
    for (const { seed, match } of watched) expect(match.refused, `seed ${seed}`).toEqual([]);
  });
});

describe('a wall across the way', () => {
  const wall = resolvePersonality(AI_PERSONALITIES.defensive, 'human', 'defensive').wall;
  it('faces the middle of the map from any corner and stays open at its ends', () => {
    if (!wall) throw new Error('the defensive personality has no wall');
    for (const hall of [
      { x: -100, z: -100 },
      { x: 100, z: 100 },
      { x: 100, z: -100 },
      { x: -100, z: 100 },
    ]) {
      const middle = wallMiddle(hall, wall);
      expect(Math.hypot(middle.x, middle.z)).toBeLessThan(Math.hypot(hall.x, hall.z));
      const lines = wallLines(hall, wall);
      expect(lines).toHaveLength(3);
      for (const { from, to } of lines) {
        const dx = Math.abs(to.x - from.x);
        const dz = Math.abs(to.z - from.z);
        // One of the eight directions, a whole number of segments long.
        expect(dx === 0 || dz === 0 || dx === dz).toBe(true);
        expect(Math.max(dx, dz) % 2).toBe(0);
      }
      // The two flanks end apart: it is no ring.
      const [, a, b] = lines;
      expect(
        Math.hypot((a?.to.x ?? 0) - (b?.to.x ?? 0), (a?.to.z ?? 0) - (b?.to.z ?? 0)),
      ).toBeGreaterThan(wall.halfFront);
    }
  });
});

describe('ending a match', () => {
  /** One Normal computer player with an army marching near the human's village. */
  function atTheGates(difficulty: 'easy' | 'normal', tick = 0) {
    const match = play(setupOf([[difficulty, 'balanced']]));
    const hall = match.hall('human');
    // Close enough for its soldiers to see the Town Hall.
    const near: Vec2 = { x: hall.x + 8, z: hall.z + 6 };
    match.state = { ...match.state, tick };
    const ids = match.add('ai-1', 'swordsman', 12, near);
    const mission: AiMission = {
      kind: 'raid',
      stage: 'march',
      target: { x: hall.x, z: hall.z },
      legs: [{ x: hall.x, z: hall.z }],
      deposit: null,
      shrine: null,
      units: ids,
      strength: totalStrength(match.state.units.filter((u) => ids.includes(u.id))),
      hop: near,
      stageAt: tick,
      hopAt: tick,
      focus: null,
      storm: null,
    };
    const ai = match.state.ai['ai-1'] as AiState;
    match.remember('ai-1', { army: { ...ai.army, mission } });
    return { match, ids, hall };
  }
  const storms = (match: Play, hall: BuildingInstance) =>
    match
      .ordersOf('ai-1')
      .some((c) => c.command.type === 'attack' && c.command.targetId === hall.id);

  it('has an attack in sight of a Town Hall go straight for it', () => {
    const { match, hall } = atTheGates('normal');
    expect(storms(match, hall)).toBe(true);
  });

  it('has Easy storm only in the endgame', () => {
    const early = atTheGates('easy');
    expect(storms(early.match, early.hall)).toBe(false);
    const late = atTheGates('easy', minutes(AI_RULES.endgameMinutes));
    expect(storms(late.match, late.hall)).toBe(true);
  });

  it('lets every army grow in the endgame, past a small limit', () => {
    const cap = (difficulty: AiDifficultyId, personality: AiPersonalityId, tick: number) =>
      armyCap({
        difficulty: AI_DIFFICULTIES[difficulty],
        personality: AI_PERSONALITIES[personality],
        knowledge: { tick },
      } as unknown as ManagerInput);
    const late = minutes(AI_RULES.endgameMinutes);
    expect(cap('easy', 'defensive', 0)).toBeLessThan(10);
    expect(cap('easy', 'defensive', late)).toBe(AI_RULES.endgameMinArmy);
    expect(cap('hard', 'aggressive', late)).toBeGreaterThan(cap('hard', 'aggressive', 0));
    expect(cap('normal', 'aggressive', 0)).toBeGreaterThan(cap('normal', 'balanced', 0));
    expect(cap('normal', 'defensive', 0)).toBeLessThan(cap('normal', 'balanced', 0));
  });

  it('marches on to the next unexplored corner when one turns out empty', () => {
    const match = play(setupOf([['normal', 'balanced']]));
    // Slot 2 of the map is nobody's in this match.
    const empty = { x: 100, z: -100 };
    const ids = match.add('ai-1', 'swordsman', 12, empty);
    const mission: AiMission = {
      kind: 'raid',
      stage: 'march',
      target: empty,
      legs: [empty],
      deposit: null,
      shrine: null,
      units: ids,
      strength: 144,
      hop: empty,
      stageAt: 0,
      hopAt: 0,
      focus: null,
      storm: null,
    };
    const ai = match.state.ai['ai-1'] as AiState;
    match.remember('ai-1', { army: { ...ai.army, mission } });
    match.run(SIMULATION_TICK_RATE * 3);
    const next = match.state.ai['ai-1']?.army.mission;
    expect(next?.stage).toBe('march');
    expect(next?.target).not.toEqual(empty);
  });
});
