import { AI_RULES, depositOf, type BuildingId, type ResourceCost } from '@roe/game-data';
import type { DepositDefinition, Vec2 } from '@roe/shared';
import type { AiKnowledge } from './knowledge.js';
import type { ManagerInput } from './manager.js';
import { distanceSq, within } from './strength.js';

/** Whether `cost` takes ore it lacks and has no mine to get. */
export const lacksSource = (knowledge: AiKnowledge, cost: ResourceCost) =>
  (['iron', 'gold'] as const).some(
    (ore) =>
      (cost[ore] ?? 0) > knowledge.stock[ore] &&
      !knowledge.buildings.some((b) => b.status === 'complete' && depositOf(b.type) === ore),
  );

/** The index of the deposit whose area holds `point`, or -1. */
export const depositAt = (deposits: readonly DepositDefinition[], point: Vec2) =>
  deposits.findIndex((d) => (d.x - point.x) ** 2 + (d.z - point.z) ** 2 <= d.radius * d.radius);

/** Whether a deposit is in its surroundings: near home, or by a shrine its side holds. */
export function isNearby(knowledge: AiKnowledge, deposit: Vec2): boolean {
  const hall = knowledge.townHall;
  if (hall && distanceSq(deposit, hall) <= AI_RULES.farGatherRadius ** 2) return true;
  return knowledge.shrines.some((s) => s.ours && within(s, deposit, AI_RULES.shrineMineRadius));
}

/**
 * The deposits of the mine's ore in its surroundings that it has seen unguarded and that
 * are still free, home ones first.
 */
export function openDeposits({ knowledge, memory }: ManagerInput, mine: BuildingId) {
  const ore = depositOf(mine);
  const hall = knowledge.townHall;
  if (!ore || !hall) return [];
  const taken = new Set(
    knowledge.buildings
      .filter((b) => depositOf(b.type) !== undefined)
      .map((b) => depositAt(knowledge.deposits, b)),
  );
  return knowledge.deposits
    .filter(
      (d, i) =>
        d.kind === ore && memory.deposits[i] === 'clear' && !taken.has(i) && isNearby(knowledge, d),
    )
    .sort((a, b) => distanceSq(a, hall) - distanceSq(b, hall));
}
