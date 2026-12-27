import { AI_RULES, isWall, productionOf, towerOf, trainsOf, UNITS } from '@roe/game-data';
import { isAnyHall } from './roles.js';
import type { Vec2 } from '@roe/shared';
import { depositAt, lacksSource } from './deposits.js';
import type { AiKnowledge } from './knowledge.js';
import type { ManagerInput } from './manager.js';
import type { AiSighting } from './state.js';
import { firstAttackTick, isEndgame } from './timing.js';
import { distanceSq, within } from './strength.js';
import { dmath } from '@roe/shared';

/** Towers this close to a building defend it. */
const TOWER_COVER = 14;
/** How much farther it would rather go than attack past one tower. */
const TOWER_COST = 35;
/** How much farther it would rather go to get at a Town Hall, which decides the game. */
const TOWN_HALL_PULL = 60;
/** In the endgame, nothing but ending it counts. */
const ENDGAME_HALL_PULL = 200;
/** How much farther a raider of the economy would go for a farm, mill or mine. */
const ECONOMY_PULL = 50;

/** Where its army waits: before its Town Hall, toward the middle of the map. */
export function rallyPoint(hall: Vec2, distance: number = AI_RULES.rallyDistance): Vec2 {
  const length = dmath.hypot(hall.x, hall.z);
  if (length < 1) return { x: hall.x, z: hall.z + distance };
  return {
    x: Math.round(hall.x - (hall.x / length) * distance),
    z: Math.round(hall.z - (hall.z / length) * distance),
  };
}

/**
 * The enemy building it would attack from `from`, of those it knows of: near ones first
 * (by the way there: round the sea on a sea map),
 * shy of towers, drawn to Town Halls and to where its allies already are. Walls are
 * never a target of their own (units break them when in the way). Null when it knows of
 * none.
 */
export function chooseTarget(input: ManagerInput, from: Vec2): AiSighting | null {
  const { knowledge, memory } = input;
  const { radius, bonus } = AI_RULES.allyPull;
  const raiding = input.personality.raidsEconomy && !isEndgame(knowledge.tick);
  let best: AiSighting | null = null;
  let bestScore = Infinity;
  for (const sighting of memory.sightings) {
    if (isWall(sighting.type) || !knowledge.isEnemy(sighting.owner)) continue;
    const cover = coverOf(memory.sightings, sighting);
    const way = Math.sqrt(distanceSq(from, sighting)) + knowledge.seaDetour(from, sighting);
    let score = way + cover * TOWER_COST;
    if (raiding) {
      if (productionOf(sighting.type)) score -= ECONOMY_PULL;
    } else if (isAnyHall(sighting.type)) {
      score -= isEndgame(knowledge.tick) ? ENDGAME_HALL_PULL : TOWN_HALL_PULL;
    }
    if (knowledge.allyUnits.some((u) => within(u, sighting, radius))) score -= bonus;
    if (score < bestScore) {
      best = sighting;
      bestScore = score;
    }
  }
  return best;
}

/** The enemy towers it knows of that cover `building`. */
export const coverOf = (sightings: readonly AiSighting[], building: AiSighting) =>
  sightings.filter(
    (s) => towerOf(s.type) && s.id !== building.id && within(s, building, TOWER_COVER),
  ).length;

/** A deposit whose guards it means to drive off, with the strength it wants for that. */
export interface CampTarget {
  deposit: number;
  at: Vec2;
  need: number;
}

/**
 * Whether its army can't grow by waiting: nothing is in training, and every unit it
 * could train needs an ore it hasn't enough of and has no mine for.
 */
export function cannotGrow({ knowledge }: ManagerInput): boolean {
  if (Object.keys(knowledge.training).length > 0) return false;
  const trainable = knowledge.buildings.flatMap((b) =>
    b.status === 'complete' ? trainsOf(b.type) : [],
  );
  if (trainable.length === 0) return false;
  return trainable.every((kind) => lacksSource(knowledge, UNITS[kind].cost));
}

/**
 * The camp it would clear next: on a deposit in its surroundings that it hasn't seen
 * unguarded, the one it reckons weakest (iron first among equals). What it hasn't seen
 * it takes to be worth `unknownCamp`; each time a camp beats it off it wants more.
 */
export function chooseCamp(input: ManagerInput): CampTarget | null {
  const { knowledge, memory, difficulty } = input;
  const hall = knowledge.townHall;
  if (!hall) return null;
  // With nothing more to come, it dares what it would otherwise grow for first.
  const stuck = cannotGrow(input);
  const mined = new Set(knowledge.buildings.map((b) => depositAt(knowledge.deposits, b)));
  let best: CampTarget | null = null;
  knowledge.deposits.forEach((deposit, i) => {
    if (memory.deposits[i] === 'clear' || mined.has(i)) return;
    if (!within(deposit, hall, AI_RULES.farGatherRadius)) return;
    const caution = (memory.army.failed[i] ?? 0) * AI_RULES.campCaution;
    const margin = stuck ? 1 : difficulty.campMargin + caution;
    const need = (memory.guards[i] ?? AI_RULES.unknownCamp) * margin;
    const better = !best || need < best.need || (need === best.need && deposit.kind === 'iron');
    if (better) best = { deposit: i, at: { x: deposit.x, z: deposit.z }, need };
  });
  return best;
}

export interface ShrineTarget {
  shrine: number;
  /** Where its army stands: inside the capture ring, on its own side. */
  at: Vec2;
  need: number;
}

/**
 * The shrine it would go for next, from its first-attack time on: one its side doesn't
 * hold, the one it reckons cheapest. What stood there when it last looked (never looked:
 * `unknownShrine`, at least `shrineMinStrength`) times its `campMargin`, plus
 * `campCaution` each time it was beaten off there.
 */
export function chooseShrine(input: ManagerInput): ShrineTarget | null {
  const { knowledge, memory, difficulty } = input;
  const hall = knowledge.townHall;
  if (!hall || knowledge.tick < firstAttackTick(input)) return null;
  let best: ShrineTarget | null = null;
  for (const shrine of knowledge.shrines) {
    if (shrine.ours) continue;
    const seen = memory.shrineGuards[shrine.id] ?? AI_RULES.unknownShrine;
    const caution = (memory.army.shrineFailed[shrine.id] ?? 0) * AI_RULES.campCaution;
    const need = Math.max(seen, AI_RULES.shrineMinStrength) * (difficulty.campMargin + caution);
    if (best && need >= best.need) continue;
    // A step from the middle toward its Town Hall: inside the ring, clear of the walls.
    const away = Math.sqrt(distanceSq(hall, shrine)) || 1;
    const at = {
      x: shrine.x + ((hall.x - shrine.x) / away) * AI_RULES.shrineStand,
      z: shrine.z + ((hall.z - shrine.z) / away) * AI_RULES.shrineStand,
    };
    best = { shrine: shrine.id, at, need };
  }
  return best;
}

/**
 * The start position it would look at next for the enemy: the nearest one (by the way
 * there), other than its own, that it hasn't had in sight.
 */
export function unscouted(knowledge: AiKnowledge, visited: readonly number[], from: Vec2) {
  /** Nearer first: straight, or where the sea lies between, by the way round. */
  const nearer = (a: Vec2, b: Vec2) => {
    const da = knowledge.seaDetour(from, a);
    const db = knowledge.seaDetour(from, b);
    if (da === 0 && db === 0) return distanceSq(a, from) - distanceSq(b, from);
    return Math.sqrt(distanceSq(a, from)) + da - (Math.sqrt(distanceSq(b, from)) + db);
  };
  const open = knowledge.startSlots
    .map((slot, index) => ({ index, x: slot.x, z: slot.z }))
    .filter((slot) => !visited.includes(slot.index))
    .sort((a, b) => nearer(a, b) || a.index - b.index);
  return open[0] ?? null;
}
