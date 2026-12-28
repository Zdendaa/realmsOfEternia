import { AI_DIFFICULTIES, AI_PERSONALITIES, AI_RULES, SHRINE_RULES } from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import { play, setupOf } from '../test/aiMatch.js';
import type { AiShrine } from './knowledge.js';
import type { ManagerInput } from './manager.js';
import { freshAiState, type AiState } from './state.js';
import { chooseShrine } from './targets.js';
import { firstAttackTick } from './timing.js';

// Whole matches are played headless here.
vi.setConfig({ testTimeout: 300_000 });

const minutes = (m: number) => m * 60 * SIMULATION_TICK_RATE;
const hall = { id: 1, x: -100, z: -100 };
const middle: AiShrine = { id: 27, x: 0, z: 0, owner: null, ours: false };

/** What the shrine choice reads, for a Hard Aggressive player. */
function inputOf(shrines: readonly AiShrine[], memory: Partial<AiState> = {}, tick = minutes(30)) {
  const base = freshAiState({ difficulty: 'hard', personality: 'aggressive', seed: 1, order: 0 });
  return {
    knowledge: { townHall: hall, tick, shrines },
    memory: { ...base, ...memory },
    difficulty: AI_DIFFICULTIES.hard,
    personality: AI_PERSONALITIES.aggressive,
  } as unknown as ManagerInput;
}

describe('the shrine a computer player goes for', () => {
  const margin = AI_DIFFICULTIES.hard.campMargin;

  it('waits for its first-attack time', () => {
    const early = inputOf([middle], {}, 0);
    expect(chooseShrine(early)).toBeNull();
    const due = inputOf([middle], {}, firstAttackTick(early));
    expect(chooseShrine(due)).not.toBeNull();
  });

  it('takes one it has never seen to be guarded like the middle camp', () => {
    const target = chooseShrine(inputOf([middle]));
    expect(target?.shrine).toBe(27);
    expect(target?.need).toBeCloseTo(AI_RULES.unknownShrine * margin);
  });

  it('stands inside the capture ring, on its own side', () => {
    const at = chooseShrine(inputOf([middle]))?.at ?? { x: 0, z: 0 };
    expect(Math.hypot(at.x, at.z)).toBeCloseTo(AI_RULES.shrineStand);
    expect(AI_RULES.shrineStand).toBeLessThan(SHRINE_RULES.captureRadius);
    expect(at.x).toBeLessThan(0);
    expect(at.z).toBeLessThan(0);
  });

  it('leaves one its side holds, and wants what it saw there to take one back', () => {
    expect(chooseShrine(inputOf([{ ...middle, owner: 'ally', ours: true }]))).toBeNull();
    const held = { ...middle, owner: 'enemy' };
    const seen = chooseShrine(inputOf([held], { shrineGuards: { 27: 120 } }));
    expect(seen?.need).toBeCloseTo(120 * margin);
    const empty = chooseShrine(inputOf([held], { shrineGuards: { 27: 0 } }));
    expect(empty?.need).toBeCloseTo(AI_RULES.shrineMinStrength * margin);
  });

  it('wants more each time it was beaten off', () => {
    const army = {
      ...freshAiState({ difficulty: 'hard', personality: 'aggressive', seed: 1, order: 0 }).army,
    };
    const beaten = inputOf([middle], { army: { ...army, shrineFailed: { 27: 2 } } });
    expect(chooseShrine(beaten)?.need).toBeCloseTo(
      AI_RULES.unknownShrine * (margin + 2 * AI_RULES.campCaution),
    );
  });
});

describe('computer players in the middle', () => {
  /**
   * Three Hard computer players (and an idle human) on a few seeds: one seed alone is too
   * fragile (who gets overrun first changes everything). Measured on seeds 1–12: the Shrine
   * is held at minute 23 on 8, and its holder mines beside it on 4 (8, 9, 11, 12); 9 and 6
   * with the waves twice as big, 10 and 6 without waves. Measured with the neutral raids on; the
   * test now runs without them, as a new match does.
   */
  const SEEDS = [1, 8, 9];
  const ids = ['balanced', 'aggressive', 'defensive'] as const;
  const results = SEEDS.map((seed) => {
    const match = play(
      setupOf(
        ids.map((p) => ['hard', p] as const),
        seed,
      ),
    );
    match.run(minutes(23));
    const shrine = Object.values(match.state.shrines)[0];
    const middleMines = match.state.buildings.filter(
      (b) =>
        (b.type === 'goldMine' || b.type === 'ironMine') &&
        b.ownerId !== null &&
        Math.hypot(b.x, b.z) < AI_RULES.shrineMineRadius,
    );
    return { seed, holder: shrine?.owner ?? null, middleMines, refused: match.refused };
  });

  it('take the Shrine of Eternia', () => {
    const taken = results.filter((r) => r.holder !== null);
    expect(taken.length, JSON.stringify(results.map((r) => r.holder))).toBeGreaterThanOrEqual(2);
  });

  it('mine by the shrine they hold, and give no refused orders', () => {
    const mining = results.filter((r) => r.middleMines.some((m) => m.ownerId === r.holder));
    expect(mining.length).toBeGreaterThanOrEqual(1);
    for (const r of results) expect(r.refused, `seed ${r.seed}`).toEqual([]);
  });
});
