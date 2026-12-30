import {
  abilityOf,
  AI_RULES,
  towerOf,
  type AbilityDefinition,
  type AbilityId,
} from '@roe/game-data';
import { isAnyHall, isUnitRole } from './roles.js';
import { SIMULATION_TICK_RATE, type EntityId, type Vec2 } from '@roe/shared';
import { abilitiesOf, abilityIssue } from '../heroes/abilities.js';
import { maxHealthOf } from '../heroes/heroes.js';
import { isFlier } from '../units/flying.js';
import type { Grave } from '../heroes/graves.js';
import type { CastTarget, UnitInstance } from '../state/units.js';
import type { AiProposal, ManagerInput } from './manager.js';
import { isDangerous, isUnsafe } from './memory.js';
import type { AiArmy, AiRevival } from './state.js';
import { distanceSq, isSoldier, strengthOf, within } from './strength.js';
import { firstAttackTick } from './timing.js';
import { rallyPoint, unscouted } from './targets.js';

const seconds = (s: number) => s * SIMULATION_TICK_RATE;

const heroesOf = ({ knowledge }: ManagerInput) => knowledge.units.filter((u) => u.hero);

const healthShare = ({ knowledge }: ManagerInput, unit: UnitInstance) =>
  unit.health / maxHealthOf(knowledge.researchState, unit);

/**
 * The heroes that are resting: one that falls below the difficulty's share of its health
 * leaves the fight, and stays out until it has recovered.
 */
function resting(input: ManagerInput): readonly EntityId[] {
  const { difficulty, memory } = input;
  const was = new Set(memory.army.resting);
  return heroesOf(input)
    .filter((hero) => {
      const share = healthShare(input, hero);
      if (was.has(hero.id)) return share < AI_RULES.heroReturnShare;
      return share < difficulty.heroRetreatShare;
    })
    .map((hero) => hero.id);
}

/** Walks resting heroes back to where the army waits, where they recover. */
function withdraw(input: ManagerInput, ids: readonly EntityId[], rally: Vec2): AiProposal[] {
  const unitIds = heroesOf(input)
    .filter((hero) => {
      if (!ids.includes(hero.id) || hero.task.kind === 'cast') return false;
      if (within(hero, rally, AI_RULES.arrived)) return false;
      const goal = hero.task.kind === 'move' ? hero.movement?.goal : undefined;
      return !goal || !within(goal, rally, AI_RULES.arrived);
    })
    .map((hero) => hero.id);
  if (unitIds.length === 0) return [];
  const at = { x: Math.round(rally.x), z: Math.round(rally.z) };
  return [{ command: { type: 'moveUnits', unitIds, ...at }, note: 'a hurt hero falls back' }];
}

/** Where to aim `definition` to catch the most of `foes`, of the spots in the hero's reach. */
function bestSpot(
  input: ManagerInput,
  hero: UnitInstance,
  ability: AbilityId,
  definition: AbilityDefinition,
  foes: readonly UnitInstance[],
): { at: Vec2; caught: number } | null {
  let best: { at: Vec2; caught: number } | null = null;
  for (const foe of foes) {
    const at = { x: foe.x, z: foe.z };
    if (!input.knowledge.castInRange(hero, ability, at)) continue;
    const caught = foes.filter((other) => within(other, at, definition.radius)).length;
    if (!best || caught > best.caught) best = { at, caught };
  }
  return best;
}

/**
 * Whether casting `ability` is worth it now, and at what: judged by what its effects do.
 * Damage, slows and stuns want enough enemies caught; boosts want enough of its own
 * fighting; healing wants as much missing health as it restores to one; a charge wants a
 * tower or Town Hall; a reveal is for finding an enemy it knows nothing of.
 */
function worthCasting(
  input: ManagerInput,
  hero: UnitInstance,
  ability: AbilityId,
): { target?: CastTarget } | null {
  const { knowledge, memory, difficulty } = input;
  const casting = difficulty.heroCasting;
  if (!casting) return null;
  const definition = abilityOf(ability);
  const { effects, radius, target } = definition;
  const has = (kind: string) => effects.some((effect) => effect.kind === kind);
  const foes = knowledge.enemyUnits.filter((u) => within(u, hero, AI_RULES.heroFightRadius));
  // Those an area on the ground can reach at all.
  const reachable = definition.groundOnly ? foes.filter((u) => !isFlier(u)) : foes;
  const friends = [...knowledge.units, ...knowledge.allyUnits];
  const around = friends.filter((u) => within(u, hero, radius));
  /** As many enemies as it asks for, or all of a smaller fight (but two at least). */
  const enough = (caught: number) =>
    caught >= Math.max(2, Math.min(casting.minTargets, reachable.length));

  if (target === 'building') {
    const prizes = knowledge.otherBuildings.filter(
      (b) =>
        knowledge.isEnemy(b.ownerId) &&
        (towerOf(b.type) || isAnyHall(b.type)) &&
        knowledge.castInRange(hero, ability, { id: b.id }),
    );
    const prize = prizes.find((b) => towerOf(b.type)) ?? prizes[0];
    return prize ? { target: { id: prize.id } } : null;
  }
  if (has('reveal')) {
    if (memory.sightings.length > 0 || knowledge.tick < firstAttackTick(input)) return null;
    const slot = unscouted(knowledge, memory.visited, hero);
    const at = slot && { x: slot.x, z: slot.z };
    return at && knowledge.castInRange(hero, ability, at) ? { target: at } : null;
  }
  if (has('heal')) {
    const amount = effects.reduce((sum, e) => sum + (e.kind === 'heal' ? e.amount : 0), 0);
    // (An ally's research isn't known: its health counts against the kind's own.)
    const hurt = (u: UnitInstance) =>
      Math.max(0, maxHealthOf(knowledge.researchState, u) - u.health);
    const missing = around.reduce((sum, u) => sum + Math.min(amount, hurt(u)), 0);
    return missing >= amount ? {} : null;
  }
  if (has('boost')) {
    const fighting = around.filter((u) => isSoldier(u) && u.combat?.targetId != null);
    return foes.length >= 2 && fighting.length >= casting.minAllies ? {} : null;
  }
  if (target === 'self') {
    // (Half a unit inside the edge, so those at it haven't stepped out when it lands.)
    const caught = reachable.filter((u) => within(u, hero, radius - 0.5)).length;
    return enough(caught) ? {} : null;
  }
  const spot = bestSpot(input, hero, ability, definition, reachable);
  return spot && enough(spot.caught) ? { target: spot.at } : null;
}

/** One ability for each hero that has a use for one now, its strongest first. */
function casts(input: ManagerInput): AiProposal[] {
  return heroesOf(input).flatMap((hero): AiProposal[] => {
    if (hero.task.kind === 'cast') return [];
    for (const ability of [...abilitiesOf(hero)].reverse()) {
      if (abilityIssue(hero, ability, input.knowledge.tick) !== null) continue;
      const use = worthCasting(input, hero, ability);
      if (!use) continue;
      return [
        {
          command: { type: 'useAbility', unitId: hero.id, ability, ...use },
          note: `hero casts ${abilityOf(ability).name.toLowerCase()}`,
        },
      ];
    }
    return [];
  });
}

/** Whether enemies it sees or remembers keep it from a grave. */
function graveContested(input: ManagerInput, grave: Grave): boolean {
  const { knowledge, memory } = input;
  return (
    knowledge.enemyUnits.some((u) => within(u, grave, AI_RULES.heroFightRadius)) ||
    isDangerous(memory, grave) ||
    isUnsafe(memory, knowledge.deposits, grave)
  );
}

/** Those who go: a serf near home; farther out, soldiers (nearest first). */
function revivers(input: ManagerInput, grave: Grave, nearHome: boolean): UnitInstance[] {
  const { knowledge, memory, claimed } = input;
  const nearest = (units: UnitInstance[]) =>
    units.sort((a, b) => distanceSq(a, grave) - distanceSq(b, grave) || a.id - b.id);
  if (nearHome) {
    const serfs = knowledge.units.filter(
      (u) =>
        isUnitRole(knowledge.faction, 'serf', u.type) &&
        (u.task.kind === 'idle' || u.task.kind === 'gather') &&
        !claimed.has(u.id),
    );
    return nearest(serfs).slice(0, 1);
  }
  const busy = new Set(memory.army.mission?.units ?? []);
  if (memory.army.scout) busy.add(memory.army.scout.unit);
  const free = knowledge.units.filter((u) => isSoldier(u) && !u.hero && !busy.has(u.id));
  const escort = nearest(free).slice(0, AI_RULES.reviveEscort);
  return escort.length === AI_RULES.reviveEscort ? escort : [];
}

/** Orders those of the revivers that aren't on their way to the grave, or at it. */
function sendTo(grave: Grave, units: readonly UnitInstance[]): AiProposal[] {
  const unitIds = units
    .filter((u) => {
      if (u.task.kind === 'revive') return u.task.graveId !== grave.id;
      if (u.combat && u.combat.targetId !== null) return false;
      if (u.task.kind === 'attackMove' && within(u.task, grave, AI_RULES.graveSpread)) {
        return false;
      }
      return !(u.task.kind === 'idle' && within(u, grave, AI_RULES.graveSpread));
    })
    .map((u) => u.id);
  if (unitIds.length === 0) return [];
  return [
    { command: { type: 'revive', unitIds, graveId: grave.id }, note: 'revive a fallen hero' },
  ];
}

/**
 * Brings back fallen heroes, one at a time: a serf walks to a grave near home, a few
 * soldiers go to one farther out, once the difficulty's delay has passed and nothing it
 * knows of stands in the way. It gives up when enemies show or it takes too long, and
 * tries again later.
 */
function revival(
  input: ManagerInput,
  rally: Vec2,
): { proposals: AiProposal[]; reviving: AiRevival | null } {
  const { knowledge, memory, difficulty } = input;
  const { reviving } = memory.army;
  const { tick, townHall } = knowledge;
  const homeward = (units: readonly UnitInstance[]): AiProposal[] =>
    units.length === 0
      ? []
      : [
          {
            command: {
              type: 'moveUnits',
              unitIds: units.map((u) => u.id),
              x: Math.round(rally.x),
              z: Math.round(rally.z),
            },
            note: 'give up a revival for now',
          },
        ];

  /** Gave one up and waiting to try again: nobody is on the way. */
  const paused = reviving && reviving.retryAt !== null;
  if (reviving && paused) {
    const waiting = tick < (reviving.retryAt ?? 0);
    if (waiting && knowledge.graves.some((g) => g.id === reviving.grave)) {
      return { proposals: [], reviving };
    }
  } else if (reviving) {
    const grave = knowledge.graves.find((g) => g.id === reviving.grave);
    const units = knowledge.units.filter((u) => reviving.units.includes(u.id));
    if (!grave) {
      // Back (or gone): the escort's next orders come from the army and the economy.
      return { proposals: [], reviving: null };
    }
    const foes = knowledge.enemyUnits.filter((u) => within(u, grave, AI_RULES.heroFightRadius));
    const outmatched =
      foes.length > 0 &&
      foes.reduce((sum, u) => sum + strengthOf(u), 0) >
        units.reduce((sum, u) => sum + strengthOf(u), 0);
    const tooLong = tick - reviving.since > seconds(AI_RULES.reviveTimeoutSeconds);
    if (units.length === 0 || outmatched || tooLong) {
      const retryAt = tick + seconds(AI_RULES.revivePauseSeconds);
      return {
        proposals: homeward(units),
        reviving: { grave: grave.id, units: [], since: tick, retryAt },
      };
    }
    return { proposals: sendTo(grave, units), reviving };
  }

  if (!townHall) return { proposals: [], reviving: null };
  for (const grave of knowledge.graves) {
    const { fallenAt } = memory.army;
    const since = fallenAt[grave.id] ?? tick;
    if (tick - since < seconds(difficulty.reviveDelaySeconds)) continue;
    if (graveContested(input, grave)) continue;
    const nearHome = within(grave, townHall, AI_RULES.reviveHomeRadius);
    const units = revivers(input, grave, nearHome);
    if (units.length === 0) continue;
    for (const unit of units) input.claimed.add(unit.id);
    return {
      proposals: sendTo(grave, units),
      reviving: { grave: grave.id, units: units.map((u) => u.id), since: tick, retryAt: null },
    };
  }
  return { proposals: [], reviving: null };
}

/** When each of its graves was first there to see: its revival delay counts from then. */
function fallen(input: ManagerInput): AiArmy['fallenAt'] {
  const { knowledge, memory } = input;
  const known = memory.army.fallenAt;
  const next = Object.fromEntries(
    knowledge.graves.map((g) => [g.id, known[g.id] ?? knowledge.tick]),
  );
  const same =
    Object.keys(next).length === Object.keys(known).length &&
    knowledge.graves.every((g) => known[g.id] !== undefined);
  return same ? known : next;
}

export interface HeroPlan {
  /** Retreats and revivals: they come before the army's orders. */
  care: AiProposal[];
  /** Abilities: given after the army's orders, so a new march order can't break them off. */
  casts: AiProposal[];
  army: Pick<AiArmy, 'resting' | 'reviving' | 'fallenAt'>;
}

/**
 * The hero manager: a badly hurt hero falls back and rests until it has recovered (the
 * army leaves it be), fallen heroes are revived, and the others use their abilities
 * where they pay off. How much of this a computer player does is its difficulty's.
 */
export function manageHeroes(input: ManagerInput): HeroPlan {
  const hall = input.knowledge.townHall ?? input.knowledge.buildings[0];
  const { army } = input.memory;
  if (!hall) {
    return {
      care: [],
      casts: [],
      army: { resting: army.resting, reviving: army.reviving, fallenAt: army.fallenAt },
    };
  }
  const rally = rallyPoint(hall);
  const rest = resting(input);
  const fallenAt = fallen(input);
  const revived = revival(
    { ...input, memory: { ...input.memory, army: { ...army, fallenAt } } },
    rally,
  );
  const unchanged =
    rest.length === army.resting.length && rest.every((id, i) => army.resting[i] === id);
  return {
    care: [...withdraw(input, rest, rally), ...revived.proposals],
    casts: casts(input),
    army: {
      resting: unchanged ? army.resting : rest,
      reviving: revived.reviving,
      fallenAt,
    },
  };
}
