/**
 * Trading at a Market, only when it is stuck: nothing else in its build order (or its
 * research order) can go ahead, and what remains needs iron or gold it has no way to mine
 * (no mine, none being built, no free deposit it has seen). It then builds a Market
 * (`manageBase`'s fallback) and buys what it lacks, with what it has most to spare of,
 * at the same prices as a human. Never in other cases, so trading can't shift the balance
 * of ordinary matches (docs/market-plan.md, M.3).
 */
import {
  AI_RULES,
  BUILDINGS,
  MARKET_RESOURCES,
  researchesAt,
  TECHNOLOGIES,
  tradesAt,
  type BuildingId,
  type ResourceCost,
} from '@roe/game-data';
import { priceAt, quoteTrade } from '../economy/market.js';
import { hasOpenDeposit, nextInBuildOrder, starvedInBuildOrder } from './base.js';
import { spend } from './budget.js';
import type { AiProposal, ManagerInput } from './manager.js';
import { nextResearch, starvedResearch } from './research.js';
import { isOff } from './style.js';

type Ore = 'iron' | 'gold';
const ORES: readonly Ore[] = ['iron', 'gold'];
const MINE_OF: Readonly<Record<Ore, BuildingId>> = { iron: 'ironMine', gold: 'goldMine' };
/** What it gives, in this order when it has as much to spare of several. */
const GIVEN = ['wood', 'stone', 'food'] as const;

/** The ore it is stuck on, how much it lacks, and for what. */
export interface Stuck {
  ore: Ore;
  short: number;
  wanted: string;
}

/** Whether it has a mine of `ore` (finished or not) or a free deposit to build one on. */
const canMine = (input: ManagerInput, ore: Ore) =>
  input.knowledge.buildings.some((b) => b.type === MINE_OF[ore]) ||
  hasOpenDeposit(input, MINE_OF[ore]);

function stuckFor(input: ManagerInput, cost: ResourceCost, wanted: string): Stuck | null {
  for (const ore of ORES) {
    const short = (cost[ore] ?? 0) - input.knowledge.stock[ore];
    if (short > 0 && !canMine(input, ore)) return { ore, short, wanted };
  }
  return null;
}

/** What it is stuck on (see above), or null: it isn't. */
export function stuckOn(input: ManagerInput): Stuck | null {
  const { knowledge, memory } = input;
  if (isOff(memory, 'trading')) return null;
  if (!isOff(memory, 'building') && nextInBuildOrder(input) === null) {
    const building = starvedInBuildOrder(input);
    const stuck = building && stuckFor(input, BUILDINGS[building].cost, BUILDINGS[building].name);
    if (stuck) return stuck;
  }
  const library = knowledge.buildings.some((b) => b.status === 'complete' && researchesAt(b.type));
  // Research under way isn't stuck: what is queued has been paid for.
  const idle = knowledge.research.queue.length === 0;
  if (library && idle && !isOff(memory, 'research') && nextResearch(input) === null) {
    const tech = starvedResearch(input);
    const stuck = tech && stuckFor(input, TECHNOLOGIES[tech].cost, TECHNOLOGIES[tech].name);
    if (stuck) return stuck;
  }
  return null;
}

/** Whether it has a Market, finished or not. */
export const hasMarket = (input: ManagerInput) =>
  input.knowledge.buildings.some((b) => tradesAt(b.type));

/**
 * Buys what it is stuck on at its finished Market: as much as it lacks (up to the most one
 * trade gives), paid with the resource it has most to spare of (wood and stone beyond
 * `surplusFactor` times its reserve, food beyond what training and miners keep), while the
 * price is at most `tradeMaxPrice`.
 */
export function manageTrade(input: ManagerInput, stuck: Stuck | null): AiProposal[] {
  if (!stuck) return [];
  const { knowledge, personality, budget } = input;
  const market = knowledge.buildings.find((b) => b.status === 'complete' && tradesAt(b.type));
  if (!market) return [];
  const { ore } = stuck;
  if (priceAt(knowledge.market, ore, knowledge.tick) > AI_RULES.tradeMaxPrice) return [];
  const keep = {
    wood: personality.reserve.wood * AI_RULES.surplusFactor,
    stone: personality.reserve.stone * AI_RULES.surplusFactor,
    food: AI_RULES.trainFoodReserve + AI_RULES.mineFoodReserve,
  };
  // The most to spare first; ties keep the order of `GIVEN` (the sort is stable).
  const [give] = [...GIVEN].sort((a, b) => budget[b] - keep[b] - (budget[a] - keep[a]));
  if (!give) return [];
  const spare = budget[give] - keep[give];
  const quote = (amount: number) => quoteTrade(knowledge.market, knowledge.tick, give, ore, amount);
  let amount = Math.min(stuck.short, MARKET_RESOURCES[ore].maxPerTrade);
  while (amount > 0 && quote(amount).pay > spare) amount--;
  if (amount === 0) return [];
  const { pay } = quote(amount);
  spend(budget, { [give]: pay });
  return [
    {
      command: { type: 'trade', buildingId: market.id, give, get: ore, amount, maxPay: pay },
      note: `trade ${pay} ${give} for ${amount} ${ore} (for ${stuck.wanted})`,
    },
  ];
}
