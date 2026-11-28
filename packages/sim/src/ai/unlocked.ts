import {
  buildingRequirementOf,
  unitRequirementOf,
  type BuildingId,
  type TechId,
  type UnitKind,
} from '@roe/game-data';
import type { AiKnowledge } from './knowledge.js';

/** Whether it has researched `requires` (always, when nothing is needed). */
const researched = (knowledge: AiKnowledge, requires: TechId | undefined) =>
  requires === undefined || knowledge.research.done.includes(requires);

/** Whether it may build (or upgrade a tower into) `building`. */
export const canBuild = (knowledge: AiKnowledge, building: BuildingId) =>
  researched(knowledge, buildingRequirementOf(building));

/** Whether it may train `kind`. */
export const canTrain = (knowledge: AiKnowledge, kind: UnitKind) =>
  researched(knowledge, unitRequirementOf(kind));
