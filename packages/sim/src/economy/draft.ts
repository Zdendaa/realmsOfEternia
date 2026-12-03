import type { ResourceAmounts, ResourceId } from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import type { FieldState } from '../state/fields.js';
import type { ConstructionProgress, GameState } from '../state/gameState.js';
import { remainingAmount } from '../state/resourceNodes.js';
import type { Cargo } from '../state/units.js';
import type { SimWorld } from '../world/createWorld.js';
import { EMPTY_STOCK } from './stock.js';

/**
 * Copy-on-write working copies of the economy for one tick. Harvesting, deposits, material
 * deliveries to construction sites and field work write here; `commit` returns the new
 * records, or the old ones (same references) when nothing changed, so per-tick state
 * changes stay cheap and stable.
 */
export interface EconomyDraft {
  readonly world: SimWorld;
  /** Who has researched what (faster chopping and growing). */
  readonly research: GameState['research'];
  /** Read through `remaining`; written by `take`. */
  nodes: Readonly<Record<number, number>>;
  stocks: Readonly<Record<PlayerId, Readonly<ResourceAmounts>>>;
  construction: Readonly<Record<EntityId, ConstructionProgress>>;
  fields: Readonly<Record<EntityId, FieldState>>;
  nodesCopied: boolean;
  stocksCopied: boolean;
  constructionCopied: boolean;
  fieldsCopied: boolean;
}

export function createEconomyDraft(
  world: SimWorld,
  state: Pick<GameState, 'resourceNodes' | 'stocks' | 'construction' | 'fields' | 'research'>,
): EconomyDraft {
  return {
    world,
    research: state.research,
    nodes: state.resourceNodes,
    stocks: state.stocks,
    construction: state.construction,
    fields: state.fields,
    nodesCopied: false,
    stocksCopied: false,
    constructionCopied: false,
    fieldsCopied: false,
  };
}

/** What is left of node `id` in this tick. */
export const remaining = (draft: EconomyDraft, id: number) =>
  remainingAmount(draft.world, draft.nodes, id);

/** Takes one unit from node `id`. Returns false if nothing is left. */
export function take(draft: EconomyDraft, id: number): boolean {
  const left = remaining(draft, id);
  if (left <= 0) return false;
  if (!draft.nodesCopied) {
    draft.nodes = { ...draft.nodes };
    draft.nodesCopied = true;
  }
  (draft.nodes as Record<number, number>)[id] = left - 1;
  return true;
}

/**
 * Hands goods in at a storage: they join the player's stock, except construction
 * material reserved for a site, which goes back to that site's reserve (it was paid
 * already; adding it again would create resources).
 */
export function deposit(draft: EconomyDraft, player: PlayerId, cargo: Cargo): void {
  if (cargo.siteId !== undefined) return;
  if (!draft.stocksCopied) {
    draft.stocks = { ...draft.stocks };
    draft.stocksCopied = true;
  }
  const stock = draft.stocks[player] ?? EMPTY_STOCK;
  (draft.stocks as Record<PlayerId, ResourceAmounts>)[player] = {
    ...stock,
    [cargo.resource]: stock[cargo.resource] + cargo.amount,
  };
}

/**
 * Takes `amount` of `resource` out of the player's stock (a worker reserving its input).
 * Returns false, changing nothing, if the stock holds less.
 */
export function withdraw(
  draft: EconomyDraft,
  player: PlayerId,
  resource: ResourceId,
  amount: number,
): boolean {
  const stock = draft.stocks[player];
  if (!stock || stock[resource] < amount) return false;
  if (!draft.stocksCopied) {
    draft.stocks = { ...draft.stocks };
    draft.stocksCopied = true;
  }
  (draft.stocks as Record<PlayerId, ResourceAmounts>)[player] = {
    ...stock,
    [resource]: stock[resource] - amount,
  };
  return true;
}

/** Records `amount` delivered units of `resource` at construction site `siteId`. */
export function deliverToSite(
  draft: EconomyDraft,
  siteId: EntityId,
  resource: ResourceId,
  amount: number,
): void {
  const progress = draft.construction[siteId];
  if (!progress || amount <= 0) return;
  if (!draft.constructionCopied) {
    draft.construction = { ...draft.construction };
    draft.constructionCopied = true;
  }
  (draft.construction as Record<EntityId, ConstructionProgress>)[siteId] = {
    ...progress,
    delivered: { ...progress.delivered, [resource]: (progress.delivered[resource] ?? 0) + amount },
  };
}

/** Replaces the state of field `id`. */
export function setField(draft: EconomyDraft, id: EntityId, field: FieldState): void {
  if (!draft.fieldsCopied) {
    draft.fields = { ...draft.fields };
    draft.fieldsCopied = true;
  }
  (draft.fields as Record<EntityId, FieldState>)[id] = field;
}

/** The tick's resulting records (unchanged references when nothing happened). */
export const commitEconomy = (draft: EconomyDraft) => ({
  resourceNodes: draft.nodes,
  stocks: draft.stocks,
  construction: draft.construction,
  fields: draft.fields,
});
