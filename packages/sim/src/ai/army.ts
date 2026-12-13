import { AI_RULES, attackOf, depositOf, isWall, towerOf, type AiRecallRule } from '@roe/game-data';
import { isAnyHall, isUnitRole } from './roles.js';
import { SIMULATION_TICK_RATE, type EntityId, type Vec2 } from '@roe/shared';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import type { UnitInstance } from '../state/units.js';
import { canHit, isFlier } from '../units/flying.js';
import type { AiKnowledge } from './knowledge.js';
import type { AiProposal, ManagerInput } from './manager.js';
import { buildingStats } from '../research/stats.js';
import { isOff } from './style.js';
import type { AiArmy, AiMission, AiState } from './state.js';
import { distanceSq, isSoldier, totalStrength, within } from './strength.js';
import {
  chooseCamp,
  chooseShrine,
  chooseTarget,
  coverOf,
  rallyPoint,
  unscouted,
} from './targets.js';
import { armyCap } from './military.js';
import { firstAttackTick, isEndgame } from './timing.js';

/** A unit ordered this close to where it should go needn't be told again. */
const SAME_GOAL = 6;
/** How far ahead of the foot soldiers' center the fliers hold (world units). */
const ESCORT_LEAD = 5;
/** Home soldiers farther than this from the rally point are called back to it. */
const AT_HOME = 14;
/** It looks for the enemy this many seconds before it may attack. */
const SCOUT_AHEAD = 180;
/** The smallest army that can spare a scout. */
const SCOUT_SPARE = 3;
/** How close to the target an army counts as having reached it. */
const REACHED = 1;
/** It turns everyone on one enemy only among this many or more. */
const FOCUS_ENEMIES = 2;

const seconds = (s: number) => s * SIMULATION_TICK_RATE;

const centroid = (points: readonly Vec2[]): Vec2 => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / Math.max(1, points.length),
  z: points.reduce((sum, p) => sum + p.z, 0) / Math.max(1, points.length),
});

/**
 * The enemies attacking its base: those within `defendRadius` of one of its buildings
 * (not across the sea from it: from there it is the long way round). Monsters by a deposit
 * only guard it, unless they have come for a building there.
 */
export function baseThreats({ knowledge }: ManagerInput): UnitInstance[] {
  // (Where a monster's home is doesn't show: only where it stands.)
  const guarding = (u: UnitInstance) =>
    u.ownerId === MONSTER_PLAYER &&
    knowledge.deposits.some((d) => within(d, u, AI_RULES.campRadius));
  return knowledge.enemyUnits.filter(
    (u) =>
      !guarding(u) &&
      knowledge.buildings.some(
        (b) => !isWall(b.type) && within(b, u, AI_RULES.defendRadius) && !knowledge.acrossSea(u, b),
      ),
  );
}

/**
 * Whether an attack on its base brings the army back, by its personality's rule
 * (`AiRecallRule`).
 */
export function mustRecall(
  { knowledge, personality }: ManagerInput,
  home: readonly UnitInstance[],
  threats: readonly UnitInstance[],
): boolean {
  // The endgame holds every army out, a Defensive one too: a player that always came home
  // never reached a Town Hall, and its matches ran to the time limit.
  const heldOut = isEndgame(knowledge.tick);
  const recall: AiRecallRule = heldOut
    ? { when: 'nearlyLost', townHallShare: AI_RULES.endgameRecallShare }
    : personality.recall;
  switch (recall.when) {
    case 'always':
      return totalStrength(threats) >= recall.minThreat;
    case 'outmatched':
      return totalStrength(home) < totalStrength(threats) * recall.homeRatio;
    case 'nearlyLost': {
      const hall = knowledge.townHall;
      if (!hall) return false;
      const full = buildingStats(knowledge.researchState, hall.ownerId, hall.type).health;
      const left = 1 - (knowledge.buildingDamage[hall.id] ?? 0) / full;
      return (
        left < recall.townHallShare && threats.some((u) => within(u, hall, AI_RULES.defendRadius))
      );
    }
  }
}

/**
 * Those of `units` that need telling to go to `goal`: not fighting (a new order would
 * break off the blow), not already on their way there, and not already there.
 */
function strays(units: readonly UnitInstance[], goal: Vec2, march: boolean): EntityId[] {
  return units
    .filter((u) => {
      if (march && u.combat?.targetId !== null) return false;
      if (u.task.kind === 'cast' || u.task.kind === 'revive') return false;
      if (u.task.kind === (march ? 'attackMove' : 'move')) {
        const to = u.task.kind === 'attackMove' ? u.task : u.movement?.goal;
        if (to && within(to, goal, SAME_GOAL)) return false;
      }
      return !(u.task.kind === 'idle' && within(u, goal, AI_RULES.arrived));
    })
    .map((u) => u.id);
}

/** One order for those of `units` that need it: attack-move, or (`march` false) walk. */
function order(units: readonly UnitInstance[], goal: Vec2, note: string, march = true) {
  const unitIds = strays(units, goal, march);
  if (unitIds.length === 0) return [];
  const at = { x: Math.round(goal.x), z: Math.round(goal.z) };
  const proposal: AiProposal = {
    command: { type: march ? 'attackMove' : 'moveUnits', unitIds, ...at },
    note: `${unitIds.length} unit(s) ${note}`,
  };
  return [proposal];
}

/** Where fliers wait for the foot soldiers: their center, a few steps toward `goal`. */
function escortPoint(ground: readonly UnitInstance[], goal: Vec2): Vec2 {
  const at = centroid(ground);
  const length = Math.sqrt(distanceSq(at, goal));
  if (length <= ESCORT_LEAD) return goal;
  return {
    x: at.x + ((goal.x - at.x) / length) * ESCORT_LEAD,
    z: at.z + ((goal.z - at.z) / length) * ESCORT_LEAD,
  };
}

/** Whether enough of `units` have caught up with `hop` (or are beyond it). */
function together(units: readonly UnitInstance[], hop: Vec2, target: Vec2): boolean {
  const left = Math.sqrt(distanceSq(hop, target));
  const there = units.filter(
    (u) => within(u, hop, AI_RULES.arrived) || Math.sqrt(distanceSq(u, target)) < left,
  );
  return there.length >= units.length * AI_RULES.togetherShare;
}

/** What it sees of the enemy around `at`, as strength: units, and towers. */
function enemyStrengthAt(knowledge: AiKnowledge, at: Vec2): number {
  const units = knowledge.enemyUnits.filter((u) => within(u, at, AI_RULES.fightRadius));
  const towers = knowledge.otherBuildings.filter(
    (b) => knowledge.isEnemy(b.ownerId) && towerOf(b.type) && within(b, at, AI_RULES.fightRadius),
  );
  return totalStrength(units) + towers.length * AI_RULES.towerStrength;
}

interface Drive {
  proposals: AiProposal[];
  mission: AiMission | null;
  failed: AiArmy['failed'];
  shrineFailed: AiArmy['shrineFailed'];
  raids: number;
}

/**
 * The enemy Town Hall an attack goes straight for: one in sight close to its army, if the
 * difficulty storms (or it is the endgame) and enough of the army is left. Once begun, it
 * stays on that Town Hall while it stands in sight.
 */
function stormTarget(input: ManagerInput, mission: AiMission, units: readonly UnitInstance[]) {
  const { knowledge, difficulty } = input;
  if (mission.kind !== 'raid') return null;
  if (!difficulty.storms && !isEndgame(knowledge.tick)) return null;
  const at = centroid(units);
  const halls = knowledge.otherBuildings.filter(
    (b) => isAnyHall(b.type) && knowledge.isEnemy(b.ownerId),
  );
  const begun = halls.find((b) => b.id === mission.storm);
  if (begun) return begun;
  const enough = isEndgame(knowledge.tick) ? AI_RULES.endgameStormStrength : AI_RULES.stormStrength;
  if (totalStrength(units) < enough) return null;
  return halls.find((b) => within(b, at, AI_RULES.stormRadius)) ?? null;
}

/** Sends everyone not already at it against the Town Hall being stormed. */
function storm(units: readonly UnitInstance[], hall: EntityId): AiProposal[] {
  const unitIds = units
    .filter((u) => u.task.kind !== 'cast')
    .filter((u) => !(u.task.kind === 'attack' && u.task.targetId === hall))
    .map((u) => u.id);
  if (unitIds.length === 0) return [];
  return [
    {
      command: { type: 'attack', unitIds, targetId: hall },
      note: `${unitIds.length} unit(s) storm the Town Hall`,
    },
  ];
}

/** Turns the army on the weakest of several enemies in its fight, one at a time. */
function focus(input: ManagerInput, mission: AiMission, units: readonly UnitInstance[]) {
  const { knowledge } = input;
  /** Whether some of the army can hit `foe`: a flier is out of reach of a melee army. */
  const reachable = (foe: { type: UnitInstance['type'] }) =>
    units.some((u) => {
      const attack = attackOf(u.type);
      return attack && !attack.siege && canHit(attack, foe);
    });
  const foes = knowledge.enemyUnits
    .filter((u) => within(u, centroid(units), AI_RULES.fightRadius))
    .filter(reachable);
  if (mission.focus !== null && foes.some((u) => u.id === mission.focus)) {
    return { focus: mission.focus, proposals: [] };
  }
  if (foes.length < FOCUS_ENEMIES) return { focus: null, proposals: [] };
  const weakest = foes.reduce((a, b) => (b.health < a.health ? b : a));
  const unitIds = units
    .filter((u) => !attackOf(u.type)?.siege && u.combat?.targetId !== null)
    // (Only those that can hit it: a melee unit's order against a flier would be refused.)
    .filter((u) => canHit(attackOf(u.type) as NonNullable<ReturnType<typeof attackOf>>, weakest))
    .filter((u) => u.combat?.targetId !== weakest.id && u.task.kind !== 'cast')
    .map((u) => u.id);
  if (unitIds.length === 0) return { focus: null, proposals: [] };
  const proposal: AiProposal = {
    command: { type: 'attack', unitIds, targetId: weakest.id },
    note: `${unitIds.length} unit(s) focus one enemy`,
  };
  return { focus: weakest.id, proposals: [proposal] };
}

/** One look at the army's expedition: gather, march and fight, or come home. */
function drive(input: ManagerInput, current: AiMission, rally: Vec2): Drive {
  const { knowledge, memory, difficulty } = input;
  const { tick } = knowledge;
  const { army } = memory;
  const result: Drive = {
    proposals: [],
    mission: null,
    failed: army.failed,
    shrineFailed: army.shrineFailed,
    raids: army.raids,
  };
  /** Whether its side holds the shrine it went for. */
  const taken = () =>
    current.shrine !== null && knowledge.shrines.some((s) => s.id === current.shrine && s.ours);
  const away = new Set([...army.resting, ...(army.reviving?.units ?? [])]);
  const alive = new Map(knowledge.units.map((u) => [u.id, u]));
  const units = current.units.flatMap((id) => (away.has(id) ? [] : (alive.get(id) ?? [])));
  const beaten = () => {
    if (current.shrine !== null) {
      const before = army.shrineFailed[current.shrine] ?? 0;
      result.shrineFailed = { ...army.shrineFailed, [current.shrine]: before + 1 };
    }
    if (current.deposit === null) return;
    const before = army.failed[current.deposit] ?? 0;
    result.failed = { ...army.failed, [current.deposit]: before + 1 };
  };
  if (units.length === 0) {
    beaten();
    return result;
  }
  let mission: AiMission = current;
  const begin = (stage: AiMission['stage'], hop: Vec2) => {
    mission = { ...mission, stage, hop, stageAt: tick, hopAt: tick, focus: null };
  };
  /** The next hop: along the way to the leg it is on, dropping the legs it has reached. */
  const advance = (from: Vec2) => {
    let { legs } = mission;
    while (legs.length > 1 && within(from, legs[0] as Vec2, AI_RULES.arrived)) {
      legs = legs.slice(1);
    }
    const hop = knowledge.alongRoute(from, legs[0] ?? mission.target, AI_RULES.marchHop);
    return { hop, legs };
  };
  const legsTo = (from: Vec2, to: Vec2) =>
    mission.kind === 'raid' ? knowledge.marchLegs(from, to) : [to];

  if (units.length !== mission.units.length) {
    mission = { ...mission, units: units.map((u) => u.id) };
  }

  if (mission.stage === 'gather') {
    const waited = tick - mission.stageAt > seconds(AI_RULES.waitSeconds);
    if (waited || together(units, rally, rally)) {
      mission = { ...mission, legs: legsTo(rally, mission.target) };
      const first = advance(centroid(units));
      begin('march', first.hop);
      mission = { ...mission, legs: first.legs, strength: totalStrength(units) };
      if (mission.kind === 'raid') result.raids = army.raids + 1;
    }
  } else if (mission.stage === 'march') {
    const own = totalStrength(units);
    const ratio = isEndgame(tick) || mission.storm !== null ? null : difficulty.retreatRatio;
    const outmatched =
      ratio !== null &&
      (enemyStrengthAt(knowledge, centroid(units)) > own * ratio ||
        own < mission.strength * AI_RULES.brokenShare);
    // (Each new leg of a march starts the clock for giving up again.)
    const tooLong = tick - mission.stageAt > seconds(AI_RULES.attackSeconds);
    if (outmatched || tooLong) {
      beaten();
      begin('retreat', rally);
    } else {
      const waited = tick - mission.hopAt > seconds(AI_RULES.waitSeconds);
      if (waited || together(units, mission.hop, mission.target)) {
        if (!within(mission.hop, mission.target, REACHED)) {
          mission = { ...mission, ...advance(mission.hop), hopAt: tick };
        } else if (mission.kind === 'camp') {
          const cleared = mission.deposit !== null && memory.deposits[mission.deposit] === 'clear';
          if (cleared) return result;
        } else if (mission.kind === 'shrine') {
          // At the shrine it stays (and fights) until its side holds it.
        } else {
          // At the target: once it is gone, on to the next one it knows of, or, knowing
          // of none, to the next start position it hasn't looked at.
          const standing = memory.sightings.some((s) => within(s, mission.target, REACHED));
          if (!standing) {
            const next =
              chooseTarget(input, mission.target) ??
              unscouted(knowledge, memory.visited, mission.target);
            if (!next) begin('retreat', rally);
            else {
              const target = { x: next.x, z: next.z };
              const legs = legsTo(mission.hop, target);
              mission = { ...mission, target, legs, stageAt: tick };
            }
          }
        }
      }
      // A cleared camp ends the expedition wherever the army stands; so does a shrine taken.
      if (mission.deposit !== null && memory.deposits[mission.deposit] === 'clear') return result;
      if (taken()) return result;
    }
  } else {
    const waited = tick - mission.stageAt > seconds(AI_RULES.waitSeconds * 2);
    if (waited || together(units, rally, rally)) return result;
  }

  if (mission.stage === 'march') {
    const hall = stormTarget(input, mission, units);
    const storming = hall?.id ?? null;
    if (storming !== mission.storm) mission = { ...mission, storm: storming };
    if (hall) {
      result.proposals.push(...storm(units, hall.id));
      result.mission = mission;
      return result;
    }
  }

  if (mission.stage === 'march' && difficulty.focusFire) {
    const turned = focus(input, mission, units);
    if (turned.focus !== mission.focus) mission = { ...mission, focus: turned.focus };
    result.proposals.push(...turned.proposals);
  }
  const note = { gather: 'gather', march: 'march', retreat: 'retreat' }[mission.stage];
  const marching = mission.stage !== 'retreat';
  // (Those on a focus order are left to it; those whose target is gone aren't on one.)
  const free = units.filter((u) => mission.focus === null || u.task.kind !== 'attack');
  const goal = mission.stage === 'march' ? mission.hop : rally;
  // Fliers keep to the army's pace: they escort the foot soldiers instead of racing ahead.
  const flying = free.filter(isFlier);
  const walking = free.filter((u) => !isFlier(u));
  result.proposals.push(...order(walking, goal, note, marching));
  if (flying.length > 0) {
    const ground = units.filter((u) => !isFlier(u));
    const escort = ground.length > 0 ? escortPoint(ground, goal) : goal;
    result.proposals.push(...order(flying, escort, `(fliers) ${note}`, marching));
  }
  result.mission = mission;
  return result;
}

/** A new expedition of `units` against a camp or a player, if one is due. */
function newMission(
  input: ManagerInput,
  units: readonly UnitInstance[],
  rally: Vec2,
): AiMission | null {
  const { knowledge, memory, personality, difficulty } = input;
  const strength = totalStrength(units);
  if (units.length === 0) return null;
  const mission = (
    kind: AiMission['kind'],
    target: Vec2,
    deposit: number | null,
    shrine: number | null = null,
  ): AiMission => ({
    kind,
    stage: 'gather',
    target: { x: target.x, z: target.z },
    legs: [],
    deposit,
    shrine,
    units: units.map((u) => u.id),
    strength,
    hop: rally,
    stageAt: knowledge.tick,
    hopAt: knowledge.tick,
    focus: null,
    storm: null,
  });
  const camp = isOff(memory, 'camps') ? null : chooseCamp(input);
  const campDue = camp && strength >= camp.need ? mission('camp', camp.at, camp.deposit) : null;
  // One that doesn't clear every camp first still wants the first: it pays for the rest.
  const mining = knowledge.buildings.some((out) => depositOf(out.type) !== undefined);
  const first = personality.campsFirst || !mining;
  if (campDue && first) return campDue;
  // Then the shrine: taken, or taken back, as soon as it is strong enough (not by one kept
  // at home: a shrine is as far out as an attack).
  const away = isOff(memory, 'shrines') || isOff(memory, 'attacks');
  const shrine = away ? null : chooseShrine(input);
  if (shrine && strength >= shrine.need) {
    return mission('shrine', shrine.at, null, shrine.shrine);
  }
  const raid = (): AiMission | null => {
    if (isOff(memory, 'attacks') || knowledge.tick < firstAttackTick(input)) return null;
    const { raidEndedAt } = memory.army;
    const late = isEndgame(knowledge.tick);
    const pause = late ? 0 : seconds(personality.attackPauseSeconds);
    if (raidEndedAt !== null && knowledge.tick < raidEndedAt + pause) return null;
    const grown = late ? 0 : memory.army.raids * personality.attackGrowth;
    const wanted = (personality.attackStrength + grown) * difficulty.attackScale;
    const soldiers = units.filter((u) => !u.hero).length;
    const full = soldiers >= armyCap(input) * AI_RULES.fullArmyShare;
    const target = chooseTarget(input, rally);
    // A covered target wants a bigger army, unless the endgame forces the issue.
    const cover =
      target && difficulty.storms && !late
        ? coverOf(memory.sightings, target) * personality.coverStrength
        : 0;
    if (strength < wanted + cover && !full) return null;
    if (target) return mission('raid', target, null);
    // An army that can't grow doesn't wait for the scout (nor does an impatient one):
    // it goes looking itself.
    const blind = full || personality.marchesBlind;
    const unknown = blind ? unscouted(knowledge, memory.visited, rally) : null;
    return unknown ? mission('raid', unknown, null) : null;
  };
  return raid() ?? campDue;
}

/** Sends one soldier to look for the enemy while it knows of no building of theirs. */
function scouting(
  input: ManagerInput,
  home: readonly UnitInstance[],
  rally: Vec2,
): { proposals: AiProposal[]; army: Pick<AiArmy, 'scout' | 'scoutedAt'> } {
  const { knowledge, memory } = input;
  const { scout, scoutedAt } = memory.army;
  const { tick } = knowledge;
  const unit = scout ? knowledge.units.find((u) => u.id === scout.unit) : undefined;
  if (scout) {
    const goal = scout.legs.at(-1) as Vec2;
    const seen = knowledge.startSlots.some(
      (slot, i) => memory.visited.includes(i) && within(slot, goal, REACHED),
    );
    if (!unit || seen || memory.sightings.length > 0) {
      const back = unit ? order([unit], rally, 'scout home', false) : [];
      return { proposals: back, army: { scout: null, scoutedAt: tick } };
    }
    let { legs } = scout;
    while (legs.length > 1 && within(unit, legs[0] as Vec2, AI_RULES.arrived)) {
      legs = legs.slice(1);
    }
    const next = legs === scout.legs ? scout : { ...scout, legs };
    return {
      proposals: order([unit], legs[0] as Vec2, 'scout', false),
      army: { scout: next, scoutedAt },
    };
  }
  const idle = { proposals: [], army: { scout, scoutedAt } };
  if (isOff(memory, 'scouting') || memory.sightings.length > 0) return idle;
  if (tick < firstAttackTick(input) - seconds(SCOUT_AHEAD)) return idle;
  if (scoutedAt !== null && tick < scoutedAt + seconds(AI_RULES.scoutPauseSeconds)) return idle;
  const spare = home.filter((u) => !u.hero && !attackOf(u.type)?.siege);
  if (home.length < SCOUT_SPARE) return idle;
  // Archers first: they see farthest.
  const chosen = spare.find((u) => isUnitRole(knowledge.faction, 'ranged', u.type)) ?? spare[0];
  const slot = unscouted(knowledge, memory.visited, rally);
  if (!chosen || !slot) return idle;
  const legs = knowledge.marchLegs(rally, slot);
  return {
    proposals: order([chosen], legs[0] as Vec2, 'scout', false),
    army: { scout: { unit: chosen.id, legs }, scoutedAt },
  };
}

export interface ArmyPlan {
  proposals: AiProposal[];
  memory: Pick<AiState, 'army' | 'visited'>;
}

/**
 * The army manager. An attack on its base comes first: the soldiers at home meet it, and
 * the army comes back too when its personality says so (`mustRecall`). Otherwise the army is on one expedition
 * at a time (gather at the rally point, march together in hops, fight, retreat when
 * outmatched): against the guards of a deposit as soon as it is strong enough, and
 * against a player from the difficulty's time on. The rest wait at the rally point, and
 * one may go looking for the enemy.
 */
export function manageArmy(input: ManagerInput): ArmyPlan {
  const { knowledge, memory } = input;
  const { army } = memory;
  let { visited } = memory;
  const hall = knowledge.townHall ?? knowledge.buildings[0];
  if (!hall) return { proposals: [], memory: { army, visited } };
  const rally = rallyPoint(hall);
  // Resting heroes and those off to revive one aren't the army's to order.
  const spoken = new Set([...army.resting, ...(army.reviving?.units ?? [])]);
  const soldiers = knowledge.units.filter((u) => isSoldier(u) && !spoken.has(u.id));
  const proposals: AiProposal[] = [];
  let { mission, failed, shrineFailed, raids } = army;

  const threats = baseThreats(input);
  const away = new Set(mission?.units ?? []);
  if (army.scout) away.add(army.scout.unit);
  let home = soldiers.filter((u) => !away.has(u.id));
  if (threats.length > 0) {
    if (mission && mustRecall(input, home, threats)) {
      mission = null;
      home = soldiers.filter((u) => u.id !== army.scout?.unit);
    }
    // Meet the attacker nearest to the Town Hall.
    const nearest = threats.reduce((a, b) => (distanceSq(b, hall) < distanceSq(a, hall) ? b : a));
    proposals.push(...order(home, nearest, 'defend the base'));
  }

  if (mission) {
    const result = drive(input, mission, rally);
    proposals.push(...result.proposals);
    ({ mission, failed, shrineFailed, raids } = result);
  }

  const scouted = scouting(input, home, rally);
  proposals.push(...scouted.proposals);
  // Every start position looked at and still no enemy found: look again.
  if (memory.sightings.length === 0 && visited.length >= knowledge.startSlots.length) {
    visited = [];
  }

  if (threats.length === 0) {
    const busy = new Set(mission?.units ?? []);
    if (scouted.army.scout) busy.add(scouted.army.scout.unit);
    const waiting = soldiers.filter((u) => !busy.has(u.id));
    if (!mission) mission = newMission(input, waiting, rally);
    if (!mission) {
      const astray = waiting.filter((u) => u.task.kind === 'idle' && !within(u, rally, AT_HOME));
      proposals.push(...order(astray, rally, 'wait at the rally point'));
    }
  }

  const next: AiArmy = {
    ...army,
    raidEndedAt:
      army.mission?.kind === 'raid' && mission?.kind !== 'raid' ? knowledge.tick : army.raidEndedAt,
    mission,
    failed,
    shrineFailed,
    raids,
    defending: threats.length > 0,
    ...scouted.army,
  };
  // The same object when nothing changed, so the state only changes when it must.
  const same = JSON.stringify(next) === JSON.stringify(army);
  return { proposals, memory: { army: same ? army : next, visited } };
}
