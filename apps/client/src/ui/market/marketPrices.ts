import { TRADED_RESOURCES, type TradedResource } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import {
  marketOf,
  pressureAt,
  priceAt,
  secondsToNormal,
  type GameState,
  type PlayerMarket,
} from '@roe/sim';

/** The panel's view of one resource's price. */
export interface ResourcePrice {
  pressure: number;
  /** Seconds until it is back to normal, rounded up to `SECONDS_STEP`. */
  seconds: number;
}

/** The recovery time is shown in steps, so the panel re-renders rarely. */
const SECONDS_STEP = 5;

/**
 * Every traded resource's price for `player` as one string ("10:200,-3:10,…"): it changes
 * only when a price moves a step or the time left passes a step, so a selector returning
 * it re-renders the panel only then.
 */
export function priceSummary(state: GameState, player: PlayerId): string {
  const market = marketOf(state.market, player);
  return TRADED_RESOURCES.map((resource) => {
    const pressure = pressureAt(market, resource, state.tick);
    const seconds = secondsToNormal(market, resource, state.tick);
    return `${pressure}:${Math.ceil(seconds / SECONDS_STEP) * SECONDS_STEP}`;
  }).join(',');
}

export function readSummary(summary: string): Record<TradedResource, ResourcePrice> {
  const parts = summary.split(',');
  return Object.fromEntries(
    TRADED_RESOURCES.map((resource, i) => {
      const [pressure = 0, seconds = 0] = (parts[i] ?? '').split(':').map(Number);
      return [resource, { pressure, seconds }];
    }),
  ) as Record<TradedResource, ResourcePrice>;
}

/** Prices as a market to quote from (on tick 0): only the pressures matter for a quote. */
export function marketFrom(prices: Record<TradedResource, ResourcePrice>): PlayerMarket {
  return Object.fromEntries(
    TRADED_RESOURCES.filter((r) => prices[r].pressure !== 0).map((r) => [
      r,
      { value: prices[r].pressure, since: 0 },
    ]),
  );
}

/** A resource's price against normal in percent, signed ("+20%", "−12%"), or '' when normal. */
export function priceChange(resource: TradedResource, pressure: number): string {
  const market: PlayerMarket = pressure === 0 ? {} : { [resource]: { value: pressure, since: 0 } };
  const percent = Math.round((priceAt(market, resource, 0) - 1000) / 10);
  if (percent === 0) return '';
  return percent > 0 ? `+${percent}%` : `−${-percent}%`;
}
