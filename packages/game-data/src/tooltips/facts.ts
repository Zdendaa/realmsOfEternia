import {
  BUILDINGS,
  gateFor,
  depositOf,
  housingOf,
  isWall,
  productionOf,
  trainsOf,
  tradesAt,
  upgradesOf,
  type BuildingId,
} from '../buildings/definitions.js';
import type { ProductionDefinition } from '../buildings/types.js';
import { RESOURCES, type ResourceId } from '../resources/definitions.js';
import { TRADED_RESOURCES } from '../economy/market.js';
import { RESOURCE_NODES } from '../resources/nodes.js';
import { UNITS } from '../units/definitions.js';
import { prerequisitesOf, TECH_IDS, TECHNOLOGIES, type TechId } from '../research/technologies.js';
import { unlocksOf } from '../research/unlocks.js';

/** One line of a tooltip: "Trains: Swordsman, Spearman". */
export interface Fact {
  label: string;
  text: string;
}

const nameOf = (resource: ResourceId) => RESOURCES[resource].name;

function productionText(production: ProductionDefinition): string {
  if (production.kind === 'harvest') return nameOf(RESOURCE_NODES[production.node].resource);
  if (production.kind === 'farm') return nameOf(production.crop);
  const { input, output } = production;
  return `${output.amount} ${nameOf(output.resource)} from ${input.amount} ${nameOf(input.resource)}`;
}

/** Facts with something to say. */
const filled = (facts: readonly (readonly [label: string, text: string | undefined])[]): Fact[] =>
  facts.flatMap(([label, text]) => (text ? [{ label, text }] : []));

/**
 * What a building does and leads to, read from its rules so it can't contradict them.
 * (The technology it needs is not here: whether it is researched depends on the player.)
 */
export function buildingFacts(id: BuildingId): Fact[] {
  const production = productionOf(id);
  const deposit = depositOf(id);
  const gate = gateFor(id);
  const housing = housingOf(id);
  return filled([
    ['Housing', housing > 0 ? `+${housing}` : undefined],
    ['Produces', production && productionText(production)],
    [
      'Trains',
      trainsOf(id)
        .map((unit) => UNITS[unit].name)
        .join(', '),
    ],
    ['Trades', tradesAt(id) ? TRADED_RESOURCES.map(nameOf).join(', ') : undefined],
    [
      'Upgrades to',
      upgradesOf(id)
        .map((to) => BUILDINGS[to].name)
        .join(', '),
    ],
    ['Can become', gate && BUILDINGS[gate].name],
    ['Place on', deposit && `${nameOf(deposit)} deposit`],
    ['Price', isWall(id) ? 'per segment' : undefined],
  ]);
}

/** What researching a technology makes available. */
export function techFacts(id: TechId): Fact[] {
  const { buildings, units } = unlocksOf(id);
  const unlocked = [...buildings.map((b) => BUILDINGS[b].name), ...units.map((u) => UNITS[u].name)];
  const next = TECH_IDS.filter((tech) => prerequisitesOf(tech).includes(id));
  return filled([
    ['Unlocks', unlocked.join(', ')],
    ['Leads to', next.map((tech) => TECHNOLOGIES[tech].name).join(', ')],
  ]);
}
