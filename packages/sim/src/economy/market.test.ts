import {
  BUILDINGS,
  MARKET_RESOURCES,
  RESOURCE_IDS,
  TRADED_RESOURCES,
  type ResourceAmounts,
  type SettlementLayout,
  type TradedResource,
} from '@roe/game-data';
import { createRng, SIMULATION_TICK_RATE, type PlayerId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { parseCommand, type Command, type TradeCommand } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { FLAT_MAP, place, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { viewOf } from '../vision/view.js';
import type { Vision } from '../vision/vision.js';
import { createWorld } from '../world/createWorld.js';
import {
  marketOf,
  NO_TRADES,
  priceAt,
  quoteTrade,
  secondsToNormal,
  type PlayerMarket,
} from './market.js';

const worth = (resource: TradedResource) => MARKET_RESOURCES[resource].worth;
const seconds = (s: number) => s * SIMULATION_TICK_RATE;

describe('what can be traded (game data)', () => {
  it('trades wood, stone, food, iron and gold, never grain, flour or mana', () => {
    expect([...TRADED_RESOURCES].sort()).toEqual(['food', 'gold', 'iron', 'stone', 'wood']);
  });

  it('recovers in whole ticks, and the Market is one per player without gold in its cost', () => {
    for (const resource of TRADED_RESOURCES) {
      const ticks = (60 * SIMULATION_TICK_RATE) / MARKET_RESOURCES[resource].recoverPerMinute;
      expect(Number.isInteger(ticks), resource).toBe(true);
    }
    expect(BUILDINGS.market.cost).toEqual({ wood: 8, stone: 8 });
    expect(BUILDINGS.market.maxPerPlayer).toBe(1);
  });
});

describe('prices', () => {
  const quote = (give: TradedResource, get: TradedResource, amount: number, market = NO_TRADES) =>
    quoteTrade(market, 0, give, get, amount);

  it('match the examples of the plan', () => {
    const first = quote('wood', 'gold', 10);
    expect(first.pay).toBe(61);
    expect(quote('wood', 'gold', 10, first.market).pay).toBe(115);
    expect(quote('stone', 'iron', 10).pay).toBe(43);
    expect(quote('stone', 'wood', 30).pay).toBe(43);
    expect(quote('food', 'gold', 5).pay).toBe(27);
  });

  it('make a round trip lose: 61 wood buy 10 gold, which buy back only 45 wood', () => {
    const there = quote('wood', 'gold', 10);
    const back = (amount: number) => quote('gold', 'wood', amount, there.market).pay;
    expect(back(45)).toBeLessThanOrEqual(10);
    expect(back(46)).toBeGreaterThan(10);
  });

  it('never let any sequence of trades in one moment gain worth', () => {
    const rng = createRng(11);
    const pick = <T>(items: readonly T[]) => items[Math.floor(rng() * items.length)] as T;
    for (let round = 0; round < 300; round++) {
      let market: PlayerMarket = NO_TRADES;
      let gained = 0;
      for (let trade = 0; trade < 12; trade++) {
        const give = pick(TRADED_RESOURCES);
        const get = pick(TRADED_RESOURCES.filter((r) => r !== give));
        const amount = 1 + Math.floor(rng() * MARKET_RESOURCES[get].maxPerTrade);
        const result = quoteTrade(market, 0, give, get, amount);
        gained += amount * worth(get) - result.pay * worth(give);
        market = result.market;
        expect(gained, `round ${round}, trade ${trade}`).toBeLessThan(0);
      }
    }
  });

  it('recover toward normal, each resource on its own clock', () => {
    const bought = quoteTrade(NO_TRADES, 0, 'wood', 'gold', 10).market;
    expect(priceAt(bought, 'gold', 0)).toBe(1200);
    expect(secondsToNormal(bought, 'gold', 0)).toBe(200);
    // Trading wood for stone meanwhile doesn't hold the gold back.
    const later = quoteTrade(bought, seconds(30), 'wood', 'stone', 5).market;
    expect(priceAt(later, 'gold', seconds(40))).toBe(1000 + 20 * 8);
    expect(priceAt(later, 'gold', seconds(200))).toBe(1000);
    expect(quoteTrade(later, seconds(400), 'wood', 'gold', 10).pay).toBe(61);
  });

  it('drift back to normal from either side, also against the player', () => {
    // Just sold stone: it is cheap to buy back, and gets dearer while waiting.
    const sold = quoteTrade(NO_TRADES, 0, 'stone', 'gold', 10).market;
    const now = quoteTrade(sold, 0, 'food', 'stone', 20).pay;
    const later = quoteTrade(sold, seconds(240), 'food', 'stone', 20).pay;
    expect(now).toBeLessThan(later);
    expect(later).toBe(quoteTrade(NO_TRADES, 0, 'food', 'stone', 20).pay);
  });

  it('stay within their limits however much is traded', () => {
    let market: PlayerMarket = NO_TRADES;
    for (let i = 0; i < 40; i++) market = quoteTrade(market, 0, 'wood', 'gold', 10).market;
    expect(priceAt(market, 'gold', 0)).toBe(2500);
    expect(priceAt(market, 'wood', 0)).toBe(500);
  });
});

const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 200])) as ResourceAmounts;
/** The Market is part of the settlement: it can't be placed until the panel exists (M.2). */
const LAYOUT: SettlementLayout = {
  ...TOWN,
  buildings: [...TOWN.buildings, { building: 'market', x: 0, z: 20, rotation: 0 }],
  startingSerfs: 0,
};

/** Alice with a finished Market (unless `market` is false), Bob next door. */
function game({ market = true, stock = RICH } = {}) {
  const world = createWorld(FLAT_MAP, LAYOUT);
  const initial = createInitialState(world, { owner: 'alice', players: ['bob'], resources: stock });
  const ctx = createSimContext(world, initial, { dev: true, visions: ['bob'] });
  let state: GameState = initial;
  const marketId = state.buildings.find((b) => b.type === 'market')?.id ?? 0;
  const g = {
    get state() {
      return state;
    },
    marketId,
    step(issuer: PlayerId, ...commands: Command[]) {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer, command })),
      );
      state = result.state;
      return result.results.map((r) => (r.ok ? [] : r.check.issues));
    },
    set(change: (s: GameState) => GameState) {
      state = change(state);
    },
    trade(
      give: TradeCommand['give'],
      get: TradeCommand['get'],
      amount: number,
      issuer: PlayerId = 'alice',
      buildingId = marketId,
      maxPay = 1000,
    ) {
      const command: Command = { type: 'trade', buildingId, give, get, amount, maxPay };
      return g.step(issuer, command)[0] ?? [];
    },
    stock: (player: PlayerId = 'alice') => state.stocks[player] as ResourceAmounts,
    view: () => viewOf(world, state, ctx.visions.get('bob') as Vision),
  };
  if (!market) {
    g.set((s) => ({
      ...s,
      buildings: s.buildings.map((b) =>
        b.id === g.marketId ? { ...b, status: 'construction' } : b,
      ),
    }));
  }
  return g;
}

describe('trading at a Market', () => {
  it('pays and receives exactly the quote, moves the prices and counts the worth', () => {
    const g = game();
    const quote = quoteTrade(NO_TRADES, g.state.tick, 'wood', 'gold', 10);
    expect(g.trade('wood', 'gold', 10)).toEqual([]);
    expect(g.stock().wood).toBe(200 - quote.pay);
    expect(g.stock().gold).toBe(210);
    expect(marketOf(g.state.market, 'alice')).toEqual(quote.market);
    expect(g.state.stats.alice?.worthTraded).toBe(40);
  });

  it('refuses what the rules forbid', () => {
    const g = game();
    const townHall = g.state.buildings[0]?.id as number;
    expect(g.trade('wood', 'gold', 1, 'bob')).toEqual(['notOwner']);
    expect(g.trade('wood', 'gold', 1, 'alice', townHall)).toEqual(['notMarket']);
    expect(g.trade('flour', 'gold', 1)).toEqual(['notTradable']);
    expect(g.trade('wood', 'mana', 1)).toEqual(['notTradable']);
    expect(g.trade('gold', 'gold', 1)).toEqual(['sameResource']);
    expect(g.trade('wood', 'gold', 0)).toEqual(['tradeTooLarge']);
    expect(g.trade('wood', 'gold', 1.5)).toEqual(['tradeTooLarge']);
    expect(g.trade('wood', 'gold', 11)).toEqual(['tradeTooLarge']);
    expect(g.trade('gold', 'wood', 31)).toEqual(['tradeTooLarge']);
    g.set((s) => ({ ...s, stocks: { ...s.stocks, alice: { ...RICH, wood: 60 } } }));
    expect(g.trade('wood', 'gold', 10)).toEqual(['notEnoughResources']);
    expect(g.trade('wood', 'gold', 5, 'alice', g.marketId, 20)).toEqual(['priceChanged']);
    g.set((s) => ({ ...s, outcome: { alice: { result: 'lost', at: s.tick } } }));
    expect(g.trade('stone', 'gold', 1)).toEqual(['gameOver']);
  });

  it('needs a finished Market, and allows only one', () => {
    const g = game({ market: false });
    expect(g.trade('wood', 'gold', 1)).toEqual(['underConstruction']);
    expect(g.step('alice', place('market', 20, 20))[0]).toContain('limitReached');
  });

  it('keeps the prices when the Market falls and is built again', () => {
    const g = game();
    g.trade('wood', 'gold', 10);
    const prices = marketOf(g.state.market, 'alice');
    g.set((s) => ({ ...s, buildings: s.buildings.filter((b) => b.id !== g.marketId) }));
    expect(g.trade('wood', 'gold', 1)).toEqual(['noBuilding']);
    expect(marketOf(g.state.market, 'alice')).toBe(prices);
  });

  it('shows each player only their own prices', () => {
    const g = game();
    g.trade('wood', 'gold', 10);
    expect(g.view().market).toEqual({});
    expect(Object.keys(g.state.market)).toEqual(['alice']);
  });

  it('reads trades from the network only when well-formed, never the issuer', () => {
    const trade = {
      type: 'trade',
      buildingId: 3,
      give: 'wood',
      get: 'gold',
      amount: 4,
      maxPay: 30,
    };
    expect(parseCommand({ ...trade, issuer: 'mallory' })).toEqual(trade);
    expect(parseCommand({ ...trade, give: 'diamonds' })).toBeNull();
    expect(parseCommand({ ...trade, amount: '4' })).toBeNull();
    expect(parseCommand({ ...trade, buildingId: 0 })).toBeNull();
    expect(parseCommand({ ...trade, maxPay: undefined })).toBeNull();
  });

  it('is deterministic', () => {
    const play = () => {
      const g = game();
      g.trade('wood', 'gold', 10);
      g.step('alice');
      g.trade('food', 'iron', 7);
      g.trade('gold', 'stone', 25);
      return g.state;
    };
    expect(play()).toEqual(play());
  });
});
