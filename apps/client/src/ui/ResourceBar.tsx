import {
  RESOURCE_IDS,
  RESOURCES,
  resourcesIn,
  type ResourceAmounts,
  type ResourceId,
} from '@roe/game-data';
import { EMPTY_STOCK, populationOf } from '@roe/sim';
import { useState } from 'react';
import { LOCAL_PLAYER, useGameStore } from '../state/gameStore';
import { useCompact } from '../state/layout';
import { IdleWorkerButton } from './guidance/IdleWorkerButton';
import { FOOD_LOW } from './guidance/lowFood';
import { POPULATION_ICON, RESOURCE_ICONS } from './icons/resourceIcons';
import { useLocalFaction } from '../state/localFaction';
import { factionWords } from '../state/factionWords';

const MAIN = resourcesIn('main');
const GOODS = resourcesIn('goods');

/** The last change per resource; `serial` restarts the flash animation. */
type Flashes = Partial<Record<ResourceId, { delta: number; serial: number }>>;

function nextFlashes(
  before: Readonly<ResourceAmounts>,
  after: Readonly<ResourceAmounts>,
  flashes: Flashes,
): Flashes {
  const next = { ...flashes };
  for (const id of RESOURCE_IDS) {
    const delta = after[id] - before[id];
    if (delta !== 0) next[id] = { delta, serial: (flashes[id]?.serial ?? 0) + 1 };
  }
  return next;
}

/**
 * Serfs and workers against housing. The selector returns a string, so the indicator
 * re-renders only when either number changes (not every tick).
 */
function PopulationIndicator() {
  const { serfs, houses } = factionWords(useLocalFaction());
  const summary = useGameStore((s) => {
    const { used, capacity } = populationOf(s.state, LOCAL_PLAYER);
    return `${used}/${capacity}`;
  });
  const [used = 0, capacity = 0] = summary.split('/').map(Number);
  const full = used >= capacity;
  return (
    <li
      className={`population ${full ? 'is-full' : ''}`}
      title={
        full
          ? `Population: no free housing. Build ${houses} for more ${serfs} and workers.`
          : `Population: ${serfs} and workers / housing`
      }
    >
      <img src={POPULATION_ICON} alt="Population" width={22} height={22} />
      <span className="resource-amount">
        {used} / {capacity}
      </span>
      <span className="resource-name">{full ? 'No free housing' : 'People'}</span>
    </li>
  );
}

/** One resource: icon, amount and the flash of its last change. */
function ResourceItem({
  id,
  amount,
  flash,
  className,
}: {
  id: ResourceId;
  amount: number;
  flash: Flashes[ResourceId];
  className?: string;
}) {
  return (
    <li title={RESOURCES[id].name} className={className}>
      <img src={RESOURCE_ICONS[id]} alt={RESOURCES[id].name} width={22} height={22} />
      <span className="resource-amount">{amount}</span>
      <span className="resource-name">{RESOURCES[id].name}</span>
      {flash && (
        <span
          key={flash.serial}
          className={`resource-delta ${flash.delta > 0 ? 'is-gain' : 'is-loss'}`}
          aria-hidden="true"
        >
          {flash.delta > 0 ? `+${flash.delta}` : flash.delta}
        </span>
      )}
    </li>
  );
}

/**
 * Top resource bar: the local player's stock (the six main resources, then the goods of
 * the production chains as a smaller group) and population. The stock part re-renders
 * only when the stock object changes (payments, deliveries), never per tick; each change
 * flashes its +/- delta.
 */
export function ResourceBar() {
  const stock = useGameStore((s) => s.state.stocks[LOCAL_PLAYER] ?? EMPTY_STOCK);
  // Previous stock kept in state and compared during render (React's "adjust state
  // when a prop changes" pattern): no effect, no extra commit.
  const [previous, setPrevious] = useState(stock);
  const [flashes, setFlashes] = useState<Flashes>({});
  if (stock !== previous) {
    setPrevious(stock);
    setFlashes(nextFlashes(previous, stock, flashes));
  }

  // Compact HUD: the goods and every name are behind a tap.
  const compact = useCompact();
  const [open, setOpen] = useState(false);

  return (
    <section className={`hud-panel resource-bar ${open ? 'is-open' : ''}`} aria-label="Resources">
      <ul>
        {MAIN.map((id) => (
          <ResourceItem
            key={id}
            id={id}
            amount={stock[id]}
            flash={flashes[id]}
            className={id === 'food' && stock.food <= FOOD_LOW ? 'is-low' : undefined}
          />
        ))}
        {GOODS.map((id, i) => (
          <ResourceItem
            key={id}
            id={id}
            amount={stock[id]}
            flash={flashes[id]}
            className={`goods ${i === 0 ? 'goods-first' : ''}`}
          />
        ))}
        <PopulationIndicator />
        <IdleWorkerButton />
        {compact && (
          <li>
            <button
              type="button"
              className="selection-action resource-more"
              aria-label="Resource details"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {open ? '✕' : '⋯'}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
