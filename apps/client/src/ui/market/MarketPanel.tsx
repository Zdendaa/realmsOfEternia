import { MARKET_RESOURCES, RESOURCES, TRADED_RESOURCES, type TradedResource } from '@roe/game-data';
import type { EntityId } from '@roe/shared';
import { EMPTY_STOCK, quoteTrade, validateCommand, type CommandIssue } from '@roe/sim';
import { useState, type CSSProperties } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../../state/gameStore';
import { RESOURCE_ICONS } from '../icons/resourceIcons';
import { IconTile } from '../tiles/IconTile';
import { InfoCard } from '../tiles/InfoCard';
import {
  marketFrom,
  priceChange,
  priceSummary,
  readSummary,
  type ResourcePrice,
} from './marketPrices';

const nameOf = (resource: TradedResource) => RESOURCES[resource].name;
const lower = (resource: TradedResource) => nameOf(resource).toLowerCase();

/** Steps of the amount: single ore, other resources by five. */
const stepOf = (resource: TradedResource) => (MARKET_RESOURCES[resource].worth > 1 ? 1 : 5);

function timeText(seconds: number) {
  if (seconds === 0) return 'Normal';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes === 0 ? `In about ${rest} s` : `In about ${minutes} min ${rest} s`;
}

/** Why the Trade button is off, in words. */
function reasonOf(issue: CommandIssue, give: TradedResource, get: TradedResource) {
  switch (issue) {
    case 'notEnoughResources':
      return `Not enough ${lower(give)}.`;
    case 'tradeTooLarge':
      return `At most ${MARKET_RESOURCES[get].maxPerTrade} ${lower(get)} in one trade.`;
    case 'priceChanged':
      return 'The price has changed: look again.';
    case 'gameOver':
      return 'The game is over.';
    default:
      return 'Trading isn’t possible now.';
  }
}

/** A resource's tile: its price against normal, and in the tooltip where it stands. */
function ResourceTile(props: {
  resource: TradedResource;
  price: ResourcePrice;
  selected: boolean;
  role: 'give' | 'get';
  onClick: () => void;
}) {
  const { resource, price, selected, role, onClick } = props;
  const { worth, maxPerTrade } = MARKET_RESOURCES[resource];
  const change = priceChange(resource, price.pressure);
  const doing = role === 'give' ? 'Give' : 'Get';
  return (
    <IconTile
      src={RESOURCE_ICONS[resource]}
      name={`${doing} ${lower(resource)}`}
      label={change || undefined}
      side="left"
      selected={selected}
      className="market-tile"
      onClick={onClick}
      tip={
        <InfoCard
          name={nameOf(resource)}
          description="Its price moves with every trade and drifts back to normal."
          facts={[
            { label: 'Worth', text: `${worth} (wood is 1)` },
            { label: 'Price now', text: change ? `${change} against normal` : 'Normal' },
            { label: 'Back to normal', text: timeText(price.seconds) },
            { label: 'Most per trade', text: `${maxPerTrade}` },
          ]}
        />
      }
    />
  );
}

/**
 * Trading at the player's own Market: what to give, what to get and how much, the exact
 * price, and the Trade button (off, with the reason, when the trade can't be made). The
 * command carries the price shown (`maxPay`).
 */
export function MarketPanel({ buildingId }: { buildingId: EntityId }) {
  const dispatch = useGameStore((s) => s.dispatch);
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  const prices = readSummary(useGameStore((s) => priceSummary(s.state, LOCAL_PLAYER)));
  const [give, setGive] = useState<TradedResource>('wood');
  const [get, setGet] = useState<TradedResource>('gold');
  const [amount, setAmount] = useState(5);
  const [rejected, setRejected] = useState<CommandIssue | null>(null);

  const max = MARKET_RESOURCES[get].maxPerTrade;
  const pay = amount <= max ? quoteTrade(marketFrom(prices), 0, give, get, amount).pay : null;
  const command = {
    type: 'trade',
    buildingId,
    give,
    get,
    amount,
    maxPay: pay ?? 0,
  } as const;
  const { state, ctx } = useGameStore.getState();
  const check = validateCommand(ctx, state, LOCAL_PLAYER, command);
  const issue = check.ok ? null : (check.issues[0] ?? null);

  const choose = (role: 'give' | 'get', resource: TradedResource) => {
    // Picking the other side's resource swaps the two.
    if (role === 'give') {
      if (resource === get) setGet(give);
      setGive(resource);
    } else {
      if (resource === give) setGive(get);
      setGet(resource);
    }
    setRejected(null);
  };
  const step = stepOf(get);
  const change = (next: number) => {
    setAmount(Math.max(1, next));
    setRejected(null);
  };
  const trade = () => {
    const result = dispatch(command);
    setRejected(result.ok ? null : (result.issues[0] ?? null));
  };

  const row = (role: 'give' | 'get') => (
    <div className="tile-row" style={{ '--places': TRADED_RESOURCES.length } as CSSProperties}>
      {TRADED_RESOURCES.map((resource) => (
        <ResourceTile
          key={resource}
          resource={resource}
          price={prices[resource]}
          role={role}
          selected={(role === 'give' ? give : get) === resource}
          onClick={() => choose(role, resource)}
        />
      ))}
    </div>
  );

  const shown = rejected ?? issue;
  return (
    <div className="training market">
      <p className="selection-meta">Give</p>
      {row('give')}
      <p className="selection-meta">Get</p>
      {row('get')}
      <div className="market-amount" role="group" aria-label="Amount">
        <button
          type="button"
          className="selection-action"
          aria-label="Less"
          onClick={() => change(Math.ceil(amount / step) * step - step)}
        >
          −
        </button>
        <output aria-label="Amount to get">{amount}</output>
        <button
          type="button"
          className="selection-action"
          aria-label="More"
          onClick={() => change(Math.floor(amount / step) * step + step)}
        >
          +
        </button>
        <button type="button" className="selection-action" onClick={() => change(max)}>
          Max
        </button>
      </div>
      {pay !== null && (
        <p className={`market-quote ${pay > stock[give] ? 'is-short' : ''}`} aria-live="polite">
          Pay <strong>{pay}</strong>
          <img src={RESOURCE_ICONS[give]} alt={nameOf(give)} width={16} height={16} />→ get{' '}
          <strong>{amount}</strong>
          <img src={RESOURCE_ICONS[get]} alt={nameOf(get)} width={16} height={16} />
        </p>
      )}
      <button
        type="button"
        className="selection-action market-trade"
        disabled={!check.ok}
        onClick={trade}
      >
        Trade
      </button>
      {shown && <p className="selection-issue">{reasonOf(shown, give, get)}</p>}
    </div>
  );
}
