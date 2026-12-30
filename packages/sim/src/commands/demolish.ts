import {
  BUILDINGS,
  DEMOLITION_RULES,
  isDemolishable,
  productionOf,
  researchesAt,
  TECHNOLOGIES,
  UNITS,
  type ResourceAmounts,
  type ResourceCost,
} from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import { refund, stockOf, withStock } from '../economy/stock.js';
import { researchOf } from '../research/research.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import { IDLE, type UnitInstance } from '../state/units.js';
import { withRally } from '../training/rally.js';
import { withoutKey } from '../training/training.js';

/** Why a building can't be demolished (beyond `noBuilding` / `notOwner`). */
export type DemolishIssue = 'noBuilding' | 'notOwner' | 'notDemolishable';

/** `share` of `cost`, each resource rounded down (so a refund below 100% never gives all back). */
export function shareOf(cost: ResourceCost, share: number): ResourceCost {
  const out: ResourceCost = {};
  for (const [resource, amount] of Object.entries(cost) as [keyof ResourceCost, number][]) {
    // The epsilon keeps exact products (10 × 0.9) from flooring a unit too low.
    const part = Math.floor(amount * share + 1e-9);
    if (part > 0) out[resource] = part;
  }
  return out;
}

/** What demolishing `building` gives back for the building itself (not its queues). */
export function demolitionRefund(building: BuildingInstance): ResourceCost {
  const share =
    building.status === 'construction'
      ? DEMOLITION_RULES.siteRefund
      : DEMOLITION_RULES.buildingRefund;
  return shareOf(BUILDINGS[building.type].cost, share);
}

/** The issuer's own building, of a type that may be torn down (all but the Town Hall). */
export function demolishIssue(
  state: GameState,
  issuer: PlayerId,
  buildingId: EntityId,
): DemolishIssue | null {
  const building = state.buildings.find((b) => b.id === buildingId);
  if (!building) return 'noBuilding';
  if (building.ownerId !== issuer) return 'notOwner';
  return isDemolishable(building.type) ? null : 'notDemolishable';
}

/**
 * Goods a worker of `building` has in hand or has already taken from the stock for its
 * current trip (a processor on its way to fetch input): they go back to the stock.
 */
function workerGoods(unit: UnitInstance, building: BuildingInstance): ResourceCost {
  const goods: ResourceCost = {};
  const cargo = unit.carrying;
  if (cargo && cargo.siteId === undefined) goods[cargo.resource] = cargo.amount;
  const production = productionOf(building.type);
  const task = unit.task;
  if (
    production?.kind === 'process' &&
    task.kind === 'work' &&
    task.phase === 'fetching' &&
    task.target > 0
  ) {
    const { resource, amount } = production.input;
    goods[resource] = (goods[resource] ?? 0) + amount * task.target;
  }
  return goods;
}

/**
 * The issuer tears down one of their buildings (checked by `demolishIssue`). A
 * construction site is cancelled, a finished building demolished; either way it is
 * simply gone (no ruin, not counted as lost), and its footprint is free again (the nav
 * grid follows `buildings`). Refunds go to the owner's stock:
 * - the building: `DEMOLITION_RULES` share of its cost (site or finished);
 * - its training queue and tower upgrade, in full;
 * - the research queue, in full, when this was the owner's last finished Library
 *   (research stops without one).
 * Units are released: its worker goes back into the population (it leaves; what it
 * carried or had taken from the stock is returned), builders, material carriers and
 * repairers stop and become idle (material carried to a site is part of its refund).
 */
export function demolish(state: GameState, issuer: PlayerId, buildingId: EntityId): GameState {
  const building = state.buildings.find((b) => b.id === buildingId);
  if (!building) return state;
  let stock: Readonly<ResourceAmounts> = refund(stockOf(state, issuer), demolitionRefund(building));

  for (const kind of state.training[building.id]?.queue ?? []) {
    stock = refund(stock, UNITS[kind].cost);
  }
  const upgrade = state.upgrades[building.id];
  if (upgrade) stock = refund(stock, BUILDINGS[upgrade.to].cost);

  let research = state.research;
  const lastLibrary =
    building.status === 'complete' &&
    researchesAt(building.type) &&
    !state.buildings.some(
      (b) =>
        b.id !== building.id &&
        b.ownerId === issuer &&
        b.status === 'complete' &&
        researchesAt(b.type),
    );
  const queued = researchOf(state.research, issuer).queue;
  if (lastLibrary && queued.length > 0) {
    for (const tech of queued) stock = refund(stock, TECHNOLOGIES[tech].cost);
    research = { ...research, [issuer]: { ...researchOf(state.research, issuer), queue: [] } };
  }

  const units: UnitInstance[] = [];
  for (const unit of state.units) {
    const task = unit.task;
    if (task.kind === 'work' && task.buildingId === building.id) {
      stock = refund(stock, workerGoods(unit, building));
      continue; // back into the population
    }
    const forSite =
      ((task.kind === 'build' || task.kind === 'deliver') && task.siteId === building.id) ||
      (task.kind === 'repair' && task.buildingId === building.id);
    const carriesForSite = unit.carrying?.siteId === building.id;
    if (!forSite && !carriesForSite) {
      units.push(unit);
      continue;
    }
    units.push({
      ...unit,
      ...(forSite ? { task: IDLE, movement: null, activity: 'idle' as const } : {}),
      carrying: carriesForSite ? null : unit.carrying,
    });
  }

  return {
    ...withStock(withRally(state, building.id, null), issuer, stock),
    buildings: state.buildings.filter((b) => b.id !== building.id),
    construction: withoutKey(state.construction, building.id),
    fields: withoutKey(state.fields, building.id),
    buildingDamage: withoutKey(state.buildingDamage, building.id),
    training: withoutKey(state.training, building.id),
    upgrades: withoutKey(state.upgrades, building.id),
    towerCooldowns: withoutKey(state.towerCooldowns, building.id),
    research,
    units,
  };
}
