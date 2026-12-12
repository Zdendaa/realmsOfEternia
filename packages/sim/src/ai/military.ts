import {
  AI_RULES,
  attackOf,
  BUILDINGS,
  isWall,
  towerOf,
  trainsOf,
  UNITS,
  upgradesOf,
  type BuildingId,
  type ResourceCost,
  type UnitKind,
} from '@roe/game-data';
import { airThreat } from './air.js';
import { isUnitRole, roleBuilding, roleUnit } from './roles.js';
import type { BuildingInstance } from '../state/gameState.js';
import { affords, sparing, spend } from './budget.js';
import type { AiProposal, ManagerInput } from './manager.js';
import { isEndgame } from './timing.js';
import { isSoldier, within } from './strength.js';
import { canBuild, canTrain } from './unlocked.js';

/** The most soldiers and siege engines it keeps now. */
export function armyCap({ difficulty, personality, knowledge }: ManagerInput): number {
  const own = difficulty.maxSoldiers * personality.armyScale;
  return isEndgame(knowledge.tick)
    ? Math.max(Math.round(own * AI_RULES.endgameArmy), AI_RULES.endgameMinArmy)
    : Math.round(own);
}

/** What it counts its soldiers by: foot soldiers and siege engines, queued ones too. */
function armyCounts({ knowledge }: ManagerInput): Map<UnitKind, number> {
  const counts = new Map<UnitKind, number>();
  const add = (kind: UnitKind) => counts.set(kind, (counts.get(kind) ?? 0) + 1);
  for (const unit of knowledge.units) if (isSoldier(unit) && !unit.hero) add(unit.type);
  for (const queue of Object.values(knowledge.training)) queue.queue.forEach(add);
  return counts;
}

/**
 * The personality's weights for foot soldiers; one that counters what it sees trains
 * twice the swordsmen against infantry and monsters, and twice the spearmen (who break
 * buildings) against walls and towers.
 */
function weights(input: ManagerInput): Partial<Record<UnitKind, number>> {
  const { personality, difficulty, knowledge, memory } = input;
  const result = { ...personality.army };
  // Against fliers, only ranged units hit back (and towers): twice the archers.
  if (airThreat(knowledge, memory, difficulty)) {
    const ranged = roleUnit(knowledge.faction, 'ranged');
    result[ranged] = (result[ranged] ?? 0) * 2;
  }
  if (!difficulty.countersEnemy) return result;
  const seen = knowledge.enemyUnits;
  const infantry = seen.filter((u) => {
    const armor = UNITS[u.type].combat.armorClass;
    return armor === 'infantry' || armor === 'siege';
  });
  const frontline = roleUnit(knowledge.faction, 'frontline');
  const pike = roleUnit(knowledge.faction, 'pike');
  if (seen.length > 0 && infantry.length * 2 >= seen.length) {
    result[frontline] = (result[frontline] ?? 0) * 2;
  }
  if (memory.sightings.some((s) => isWall(s.type) || towerOf(s.type))) {
    result[pike] = (result[pike] ?? 0) * 2;
  }
  return result;
}

/** Its soldiers and siege engines, those queued too. */
export const soldierCount = (input: ManagerInput) =>
  [...armyCounts(input).values()].reduce((sum, n) => sum + n, 0);

/**
 * Fills its training queues: the kind furthest below its share among those it can pay
 * for, and siege engines (up to the personality's) once it knows of an enemy base.
 */
function training(input: ManagerInput): AiProposal[] {
  const { knowledge, personality, difficulty, memory } = input;
  const counts = armyCounts(input);
  let total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const share = weights(input);
  const trainers = knowledge.buildings.filter(
    (b) => b.status === 'complete' && trainsOf(b.type).length > 0,
  );
  return trainers.flatMap((building): AiProposal[] => {
    const queued = knowledge.training[building.id]?.queue.length ?? 0;
    const queueLimit = difficulty.queuePerBuilding + personality.extraQueue;
    if (queued >= queueLimit || total >= armyCap(input)) return [];
    /** How far a kind is below its share: lower is more wanted; null: not wanted. */
    const filled = (kind: UnitKind): number | null => {
      const have = counts.get(kind) ?? 0;
      if (attackOf(kind)?.siege) {
        const towers = memory.sightings.filter((s) => towerOf(s.type)).length;
        const more =
          isUnitRole(knowledge.faction, 'siegeRanged', kind) &&
          (difficulty.storms || isEndgame(knowledge.tick)) &&
          towers >= AI_RULES.fortifiedTowers
            ? AI_RULES.extraCatapults
            : 0;
        const limit = (personality.siege[kind] ?? 0) + more;
        return memory.sightings.length > 0 && have < limit ? have / limit : null;
      }
      // Its fliers: up to the personality's number.
      if (isUnitRole(knowledge.faction, 'air', kind)) {
        return have < personality.air ? have / personality.air : null;
      }
      const weight = share[kind] ?? 0;
      return weight > 0 ? (have + 1) / weight : null;
    };
    let best: { kind: UnitKind; level: number } | null = null;
    for (const kind of trainsOf(building.type)) {
      const level = filled(kind);
      // The first few soldiers don't wait for what is saved up: a camp wants clearing.
      const opening = total < AI_RULES.openingArmy;
      if (level === null || !canTrain(knowledge, kind)) continue;
      if (!sparing(input, UNITS[kind].cost, opening)) continue;
      if (!best || level < best.level) best = { kind, level };
    }
    if (!best) return [];
    spend(input.budget, UNITS[best.kind].cost);
    counts.set(best.kind, (counts.get(best.kind) ?? 0) + 1);
    total++;
    return [
      {
        command: { type: 'trainUnit', buildingId: building.id, unit: best.kind },
        note: `train ${UNITS[best.kind].name.toLowerCase()}`,
      },
    ];
  });
}

/** The types a tower of `from` goes through to become `to`; null: it never can. */
export function towerPath(from: BuildingId, to: BuildingId): BuildingId[] | null {
  for (const next of upgradesOf(from)) {
    if (next === to) return [next];
    const rest = towerPath(next, to);
    if (rest) return [next, ...rest];
  }
  return null;
}

/**
 * The tower it would upgrade now, and into what: one step along the way to its
 * personality's type. A tower it has begun with goes first; it begins no more of them
 * than its personality's limit.
 */
export function towerUpgradeStep(
  input: ManagerInput,
): { tower: BuildingInstance; to: BuildingId } | null {
  const { knowledge, personality } = input;
  const target = personality.towerUpgrade;
  if (!target) return null;
  // The types past the first (wooden) tower on the way: those are begun.
  const begun = new Set(towerPath(roleBuilding(knowledge.faction, 'tower1'), target) ?? [target]);
  const started = knowledge.buildings.filter(
    (b) => begun.has(b.type) || knowledge.upgrades[b.id],
  ).length;
  const calm = (tower: BuildingInstance) =>
    !knowledge.enemyUnits.some((u) => within(u, tower, AI_RULES.defendRadius));
  const ready = knowledge.buildings.filter(
    (b) =>
      b.status === 'complete' &&
      !knowledge.upgrades[b.id] &&
      (begun.has(b.type) || started < personality.maxUpgrades) &&
      towerPath(b.type, target) !== null &&
      calm(b),
  );
  const tower = ready.find((b) => begun.has(b.type)) ?? ready[0];
  const to = tower && towerPath(tower.type, target)?.[0];
  return tower && to ? { tower, to } : null;
}

/** Upgrades a tower when it can spare it (and has researched what the step needs). */
function upgrades(input: ManagerInput): AiProposal[] {
  const step = towerUpgradeStep(input);
  if (!step || !canBuild(input.knowledge, step.to)) return [];
  const { tower, to } = step;
  const cost: ResourceCost = BUILDINGS[to].cost;
  if (!affords(input.budget, cost) || !sparing(input, cost)) return [];
  spend(input.budget, cost);
  return [
    {
      command: { type: 'upgradeTower', buildingId: tower.id, to },
      note: `upgrade tower to ${BUILDINGS[to].name.toLowerCase()}`,
    },
  ];
}

/** The military manager: what to train, and tower upgrades. */
export const manageMilitary = (input: ManagerInput): AiProposal[] => [
  ...training(input),
  ...upgrades(input),
];
