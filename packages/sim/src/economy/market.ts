import {
  MARKET_RESOURCES,
  MARKET_RULES,
  TRADED_RESOURCES,
  type TradedResource,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type PlayerId } from '@roe/shared';

/**
 * A resource's price pressure for one player: buying a unit raises it by 1, selling one
 * lowers it by 1. It recovers one step toward 0 every `stepTicks`, counted from `since`
 * (so trading one resource never holds back the recovery of another).
 */
export interface Pressure {
  value: number;
  since: number;
}

/** One player's prices; a resource without an entry is at its normal price. */
export type PlayerMarket = Readonly<Partial<Record<TradedResource, Pressure>>>;

/** Prices by player; a player without an entry has never traded. */
export type MarketState = Readonly<Record<PlayerId, PlayerMarket>>;

export const NO_TRADES: PlayerMarket = Object.freeze({});

export const marketOf = (market: MarketState, player: PlayerId | null): PlayerMarket =>
  (player !== null ? market[player] : undefined) ?? NO_TRADES;

/** Ticks per recovery step: a whole number for every resource at 10 ticks a second. */
const stepTicks = (resource: TradedResource) =>
  (60 * SIMULATION_TICK_RATE) / MARKET_RESOURCES[resource].recoverPerMinute;

const worthOf = (resource: TradedResource) => MARKET_RESOURCES[resource].worth;

/** The pressures within which the price stays between its limits. */
function limitsOf(resource: TradedResource) {
  const step = MARKET_RULES.impactPerMille * worthOf(resource);
  return {
    min: Math.ceil((MARKET_RULES.minPerMille - 1000) / step),
    max: Math.floor((MARKET_RULES.maxPerMille - 1000) / step),
  };
}

const clampPressure = (resource: TradedResource, value: number) => {
  const { min, max } = limitsOf(resource);
  return Math.max(min, Math.min(max, value));
};

/** `pressure` after recovering until `tick`; null once it is back at 0. */
function recover(resource: TradedResource, pressure: Pressure, tick: number): Pressure | null {
  const step = stepTicks(resource);
  const steps = Math.floor(Math.max(0, tick - pressure.since) / step);
  const size = Math.abs(pressure.value);
  if (steps >= size) return null;
  return {
    value: pressure.value - Math.sign(pressure.value) * steps,
    since: pressure.since + steps * step,
  };
}

/** A resource's pressure on `tick` (0: normal price). */
export const pressureAt = (market: PlayerMarket, resource: TradedResource, tick: number) => {
  const pressure = market[resource];
  return pressure ? (recover(resource, pressure, tick)?.value ?? 0) : 0;
};

/** A unit's price at `pressure`, in thousandths of a unit of worth. */
const unitPrice = (resource: TradedResource, pressure: number) =>
  worthOf(resource) * (1000 + MARKET_RULES.impactPerMille * worthOf(resource) * pressure);

/** A resource's price against normal on `tick`, in thousandths (1000: normal). */
export const priceAt = (market: PlayerMarket, resource: TradedResource, tick: number) =>
  unitPrice(resource, pressureAt(market, resource, tick)) / worthOf(resource);

/** Seconds until a resource's price is back to normal (0: it is). */
export function secondsToNormal(market: PlayerMarket, resource: TradedResource, tick: number) {
  const pressure = market[resource];
  const now = pressure && recover(resource, pressure, tick);
  if (!now) return 0;
  const ticks = Math.abs(now.value) * stepTicks(resource) - (tick - now.since);
  return Math.ceil(ticks / SIMULATION_TICK_RATE);
}

export interface TradeQuote {
  /** Units of the given resource the trade takes. */
  pay: number;
  /** The player's prices after the trade. */
  market: PlayerMarket;
}

/**
 * What getting `amount` of `get` for `give` costs on `tick`: each unit bought is paid at
 * the pressure before it, each unit sold at the pressure after it, so buying and selling
 * walk the same steps and a round trip loses exactly the fee. The fee is taken from what
 * is given. Pure; whole numbers only. Prices drift back to normal from either side, so a
 * price that an earlier trade made favourable gets worse with time (hence `maxPay`).
 */
export function quoteTrade(
  market: PlayerMarket,
  tick: number,
  give: TradedResource,
  get: TradedResource,
  amount: number,
): TradeQuote {
  const sinceOf = (resource: TradedResource) => {
    const pressure = market[resource];
    return (pressure && recover(resource, pressure, tick)?.since) ?? tick;
  };
  let bought = pressureAt(market, get, tick);
  let cost = 0;
  for (let i = 0; i < amount; i++) {
    cost += unitPrice(get, bought);
    bought = clampPressure(get, bought + 1);
  }
  let sold = pressureAt(market, give, tick);
  let proceeds = 0;
  let pay = 0;
  // Proceeds after the fee must cover the cost.
  while (proceeds * (100 - MARKET_RULES.feePercent) < cost * 100) {
    sold = clampPressure(give, sold - 1);
    proceeds += unitPrice(give, sold);
    pay++;
  }
  const after = (resource: TradedResource): Pressure | null => {
    if (resource === get || resource === give) {
      const value = resource === get ? bought : sold;
      return value === 0 ? null : { value, since: sinceOf(resource) };
    }
    const pressure = market[resource];
    return (pressure && recover(resource, pressure, tick)) ?? null;
  };
  const next = Object.fromEntries(
    TRADED_RESOURCES.flatMap((resource) => {
      const pressure = after(resource);
      return pressure ? [[resource, pressure] as const] : [];
    }),
  );
  return { pay, market: next };
}

/** The worth of an amount of a resource at the base price (statistics, the AI). */
export const worthOfAmount = (resource: TradedResource, amount: number) =>
  worthOf(resource) * amount;
