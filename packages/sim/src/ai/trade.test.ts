import {
  AI_PERSONALITIES,
  AI_RULES,
  RESOURCE_IDS,
  SKIRMISH_MAP,
  type AiOverrides,
  type BuildingId,
  type ResourceAmounts,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import type { TradeCommand } from '../commands/types.js';
import type { BuildingInstance } from '../state/gameState.js';
import { play, setupOf, type Play } from '../test/aiMatch.js';

vi.setConfig({ testTimeout: 120_000 });

const seconds = (s: number) => s * SIMULATION_TICK_RATE;
const stockOf = (amounts: Partial<ResourceAmounts>) =>
  ({ ...Object.fromEntries(RESOURCE_IDS.map((id) => [id, 0])), ...amounts }) as ResourceAmounts;
const PLENTY = stockOf({ wood: 200, stone: 200, food: 100, gold: 20 });
/** Its soldiers stay home: no camp is cleared, so its deposits stay guarded. */
const HOME = ['camps', 'attacks', 'scouting'] as const;
/** It wants Forged Blades I (3 iron, 2 gold) and nothing else, and builds nothing more. */
const WANTS_BLADES: AiOverrides = { personality: { research: ['forgedBlades1'], buildOrder: [] } };

interface Options {
  buildings?: readonly BuildingId[];
  stock?: ResourceAmounts;
  overrides?: AiOverrides;
}

/**
 * A Balanced computer player with these finished buildings beside its village, and stock.
 * Whatever Market its village has is taken away: `buildings` says whether it has one.
 */
function trader({ buildings = ['library', 'market'], stock = PLENTY, overrides }: Options = {}) {
  const base = setupOf([['normal', 'balanced']]);
  const match = play({
    ...base,
    seats: base.seats.map((seat) =>
      seat.player === 'ai-1'
        ? {
            ...seat,
            controller: {
              kind: 'ai' as const,
              difficulty: 'normal' as const,
              personality: 'balanced' as const,
              overrides: { ...overrides, off: [...HOME, ...(overrides?.off ?? [])] },
            },
          }
        : seat,
    ),
  });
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
    buildings: [
      ...match.state.buildings.filter((b) => !(b.ownerId === 'ai-1' && b.type === 'market')),
      ...standing,
    ],
    stocks: { ...match.state.stocks, 'ai-1': stock },
  };
  // Its first soldiers: research waits for them.
  match.add('ai-1', 'archer', AI_RULES.openingArmy + 1, { x: hall.x + 8, z: hall.z + 8 });
  return match;
}

const trades = (match: Play) =>
  match.given.flatMap((g) => (g.command.type === 'trade' ? [g.command as TradeCommand] : []));
const markets = (match: Play) =>
  match.state.buildings.filter((b) => b.ownerId === 'ai-1' && b.type === 'market');

describe('computer players at the Market', () => {
  it('stuck on ore they cannot mine, buy exactly what they lack once, then use it', () => {
    const match = trader({ overrides: WANTS_BLADES });
    match.run(seconds(60));
    // Stone: of wood and stone (200 each) it keeps less stone back.
    expect(trades(match)).toEqual([
      expect.objectContaining({ give: 'stone', get: 'iron', amount: 3 }),
    ]);
    expect(match.state.research['ai-1']?.queue.concat(match.state.research['ai-1'].done)).toContain(
      'forgedBlades1',
    );
    expect(match.refused).toEqual([]);
  });

  it('build a Market when stuck without one, and only one', () => {
    const match = trader({ buildings: ['library'], overrides: WANTS_BLADES });
    match.run(seconds(150));
    expect(markets(match)).toHaveLength(1);
    expect(match.refused).toEqual([]);
  });

  it('neither build one nor trade when they could mine it', () => {
    // With a mine of their own...
    const mined = trader({ buildings: ['library', 'market', 'ironMine'], overrides: WANTS_BLADES });
    mined.run(seconds(60));
    expect(trades(mined)).toEqual([]);
    // ...or a free deposit they have seen.
    const open = trader({ buildings: ['library'], overrides: WANTS_BLADES });
    open.remember('ai-1', {
      deposits: Object.fromEntries(SKIRMISH_MAP.deposits?.map((_, i) => [i, 'clear']) ?? []),
    });
    open.run(seconds(150));
    expect(markets(open)).toEqual([]);
    expect(trades(open)).toEqual([]);
  });

  it('never trade with trading switched off', () => {
    const match = trader({
      buildings: ['library'],
      overrides: { ...WANTS_BLADES, off: ['trading'] },
    });
    match.run(seconds(150));
    expect(markets(match)).toEqual([]);
    expect(trades(match)).toEqual([]);
  });

  it('keep their reserves: pay only from what they have to spare', () => {
    const { reserve } = AI_PERSONALITIES.balanced;
    const keep = { wood: reserve.wood * 3, stone: reserve.stone * 3, food: 12 };
    // Spare: 5 wood, 10 stone, 2 food. Three iron cost more than 10 stone: it buys two.
    const stock = stockOf({ wood: keep.wood + 5, stone: keep.stone + 10, food: 14, gold: 20 });
    const match = trader({ stock, overrides: { ...WANTS_BLADES, off: ['economy'] } });
    match.run(seconds(20));
    const [first] = trades(match);
    expect(first).toEqual(expect.objectContaining({ give: 'stone', get: 'iron', amount: 2 }));
    expect(match.state.stocks['ai-1']?.stone).toBeGreaterThanOrEqual(keep.stone);
    expect(match.refused).toEqual([]);
  });
});
