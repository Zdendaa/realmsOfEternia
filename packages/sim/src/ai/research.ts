/**
 * The research manager: what to research next at its Library. It researches one
 * technology at a time, through the same command and at the same price as a human, so
 * nothing is free on any difficulty. What its build order, wall or tower upgrade is
 * waiting for comes first, then its personality's order; what a technology needs comes
 * before it.
 *
 * It doesn't save up: soldiers don't leave the price in the stock, so research is paid
 * from what they leave (mostly while its army or its queues are full). Saving up cost
 * it soldiers in the middle of the match, and lost it matches (measured in 9.5). Serfs
 * do gather toward the price.
 */
import {
  AI_RULES,
  buildingRequirementOf,
  prerequisitesOf,
  researchesAt,
  TECHNOLOGIES,
  towerOf,
  type BuildingId,
  type ResourceCost,
  type TechId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { lockedInBuildOrder } from './base.js';
import { affords, sparing, spend } from './budget.js';
import { lacksSource } from './deposits.js';
import type { AiProposal, ManagerInput } from './manager.js';
import { armyCap, soldierCount, towerUpgradeStep } from './military.js';
import type { AiStudy } from './state.js';
import { isOff } from './style.js';

/** The technologies what it wants to do next is waiting for, most pressing first. */
function demands(input: ManagerInput): TechId[] {
  const { knowledge, memory, personality } = input;
  const waitingFor: BuildingId[] = [];
  if (!isOff(memory, 'building')) waitingFor.push(...lockedInBuildOrder(input));
  const { wall } = personality;
  if (wall && !isOff(memory, 'walls')) {
    const towers = knowledge.buildings.filter((b) => towerOf(b.type) !== undefined).length;
    if (towers >= wall.afterTowers) waitingFor.push(wall.building);
  }
  if (!isOff(memory, 'training')) {
    const upgrade = towerUpgradeStep(input);
    if (upgrade) waitingFor.push(upgrade.to);
  }
  return waitingFor.flatMap((building) => buildingRequirementOf(building) ?? []);
}

/** `tech` with everything it needs, in the order to research them. */
const withPrerequisites = (tech: TechId): TechId[] => [
  ...prerequisitesOf(tech).flatMap(withPrerequisites),
  tech,
];

/**
 * The next technology it would research: the first of what is demanded and of its
 * personality's order that it lacks, can start now (all it needs is done) and has a way
 * to pay for (an ore it is short of needs a mine).
 */
export function nextResearch(input: ManagerInput): TechId | null {
  const { knowledge, personality } = input;
  const { done } = knowledge.research;
  const wanted = [...demands(input), ...personality.research].flatMap(withPrerequisites);
  return (
    wanted.find(
      (tech) =>
        !done.includes(tech) &&
        prerequisitesOf(tech).every((p) => done.includes(p)) &&
        !lacksSource(knowledge, TECHNOLOGIES[tech].cost),
    ) ?? null
  );
}

/** The first technology it wants and could start but can't pay for lack of a mine, or null. */
export function starvedResearch(input: ManagerInput): TechId | null {
  const { knowledge, personality } = input;
  const { done } = knowledge.research;
  const wanted = [...demands(input), ...personality.research].flatMap(withPrerequisites);
  return (
    wanted.find(
      (tech) =>
        !done.includes(tech) &&
        prerequisitesOf(tech).every((p) => done.includes(p)) &&
        lacksSource(knowledge, TECHNOLOGIES[tech].cost),
    ) ?? null
  );
}

export interface ResearchPlan {
  proposals: AiProposal[];
  /** What it means to research next, and what that waits for. */
  study: AiStudy | null;
}

export function manageResearch(input: ManagerInput): ResearchPlan {
  const { knowledge, memory, difficulty } = input;
  const idle: ResearchPlan = { proposals: [], study: null };
  const library = knowledge.buildings.find((b) => b.status === 'complete' && researchesAt(b.type));
  // Under attack, everything goes into soldiers.
  if (!library || knowledge.research.queue.length > 0 || memory.army.defending) return idle;
  const tech = nextResearch(input);
  if (!tech) return idle;

  const cost: ResourceCost = TECHNOLOGIES[tech].cost;
  const { done, readyAt } = knowledge.research;
  const pause = difficulty.buildPauseSeconds * SIMULATION_TICK_RATE;
  const opening = Math.min(AI_RULES.openingArmy, armyCap(input));
  let waiting: AiStudy['waiting'] = null;
  // Its first soldiers come before any research.
  if (!isOff(memory, 'training') && soldierCount(input) < opening) waiting = 'army';
  // With nothing queued, `readyAt` is when the last one finished.
  else if (done.length > 0 && knowledge.tick < readyAt + pause) waiting = 'pause';
  else if (!affords(input.budget, cost) || !sparing(input, cost)) {
    waiting = 'resources';
  }
  const study: AiStudy = { tech, waiting };
  if (waiting) return { proposals: [], study };
  spend(input.budget, cost);
  return {
    proposals: [
      {
        command: { type: 'startResearch', buildingId: library.id, tech },
        note: `research ${TECHNOLOGIES[tech].name}`,
      },
    ],
    study,
  };
}
