import {
  AI_RULES,
  BUILDINGS,
  depositOf,
  RESOURCE_IDS,
  TECHNOLOGIES,
  type ResourceAmounts,
  type ResourceCost,
} from '@roe/game-data';
import type { ManagerInput } from './manager.js';

/**
 * What is left to spend in one decision: the stock, less what the managers before have
 * already committed, so no two of them count on the same resources.
 */
export type Budget = ResourceAmounts;

export const affords = (budget: Budget, cost: ResourceCost) =>
  RESOURCE_IDS.every((id) => (cost[id] ?? 0) <= budget[id]);

export function spend(budget: Budget, cost: ResourceCost): void {
  for (const id of RESOURCE_IDS) budget[id] -= cost[id] ?? 0;
}

/** What the goal of its build order costs: other spending leaves that in the stock. */
const savedForBuilding = ({ memory }: ManagerInput): ResourceCost =>
  memory.goal ? BUILDINGS[memory.goal.building].cost : {};

/** What the technology it is saving up for costs (not while something else holds it back). */
export const savedForStudy = ({ memory }: ManagerInput): ResourceCost =>
  memory.study && memory.study.waiting === 'resources' ? TECHNOLOGIES[memory.study.tech].cost : {};

/**
 * Whether the budget pays for `cost` on top of what is being saved up or held back: its
 * next building, the technology it saves for (unless `study` is false: the research
 * itself) and food for training and mines. With `opening`, nothing saved up counts.
 */
export function sparing(
  input: ManagerInput,
  cost: ResourceCost,
  { opening = false, study = true } = {},
): boolean {
  const saved = opening ? [] : [savedForBuilding(input), ...(study ? [savedForStudy(input)] : [])];
  const miners = input.knowledge.buildings.some((b) => depositOf(b.type) !== undefined);
  const food = AI_RULES.trainFoodReserve + (miners ? AI_RULES.mineFoodReserve : 0);
  return RESOURCE_IDS.every((id) => {
    const needed = cost[id] ?? 0;
    if (needed === 0) return true;
    const reserve =
      saved.reduce((sum, held) => sum + (held[id] ?? 0), 0) + (id === 'food' ? food : 0);
    return input.budget[id] - needed >= reserve;
  });
}
