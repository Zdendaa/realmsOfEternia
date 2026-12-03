import type { ResourceId } from '../resources/definitions.js';

/** How one resource is traded at a Market. */
export interface TradedResourceDefinition {
  /** Base value against the other traded resources (1 wood is worth 1, 1 gold 4). */
  worth: number;
  /** Units a minute its price recovers toward normal, from either side. */
  recoverPerMinute: number;
  /** The most of it one trade gives. */
  maxPerTrade: number;
}

/**
 * What can be traded at a Market, and how. A resource not listed can't be traded: grain
 * and flour (that would skip the mill and bakery), mana, and any later underground ore.
 */
export const MARKET_RESOURCES = {
  wood: { worth: 1, recoverPerMinute: 20, maxPerTrade: 30 },
  stone: { worth: 1, recoverPerMinute: 20, maxPerTrade: 30 },
  food: { worth: 1, recoverPerMinute: 20, maxPerTrade: 30 },
  iron: { worth: 3, recoverPerMinute: 4, maxPerTrade: 10 },
  gold: { worth: 4, recoverPerMinute: 3, maxPerTrade: 10 },
} as const satisfies Partial<Record<ResourceId, TradedResourceDefinition>>;

export type TradedResource = keyof typeof MARKET_RESOURCES;

export const TRADED_RESOURCES = Object.keys(MARKET_RESOURCES) as readonly TradedResource[];

export const isTradedResource = (value: unknown): value is TradedResource =>
  typeof value === 'string' && Object.hasOwn(MARKET_RESOURCES, value);

/**
 * How prices move (see docs/market-plan.md). Each player has a pressure per resource:
 * buying a unit raises it by 1, selling one lowers it by 1. A unit's price at pressure P
 * is `worth × (1000 + impactPerMille × worth × P)` thousandths, kept within the limits.
 */
export const MARKET_RULES = {
  /** Share of what is given that the Market keeps, in percent. */
  feePercent: 15,
  /** Price change per unit traded and point of worth, in thousandths. */
  impactPerMille: 5,
  /** Lowest and highest price, in thousandths of the base price. */
  minPerMille: 500,
  maxPerMille: 2500,
} as const;
