import { BUILDINGS, isHeroId, UNITS, type BuildingDefinition } from '@roe/game-data';
import type { Hits } from '../combat/damage.js';
import type { Projectile } from '../combat/projectiles.js';
import type { Death } from '../heroes/heroes.js';
import { triggersOf } from '../mission/mission.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import type { UnitInstance } from '../state/units.js';
import type { SimWorld } from '../world/createWorld.js';
import type { SimEvent } from './types.js';

/** What one tick leaves behind to tell what happened in it. */
export interface TickRecord {
  /** The state the tick started from, before any command. */
  before: GameState;
  /** After the commands, before anything moved. */
  commanded: GameState;
  /** The finished tick. */
  after: GameState;
  /** The tick's units, the newly dead included. */
  units: readonly UnitInstance[];
  hits: Hits;
  deaths: readonly Death[];
  /** Shots released and shots that landed on this tick. */
  released: readonly Projectile[];
  landed: readonly Projectile[];
  trained: readonly { unit: UnitInstance }[];
  researched: readonly {
    player: string;
    tech: Extract<SimEvent, { kind: 'researched' }>['tech'];
  }[];
}

const materialOf = (type: BuildingInstance['type']) =>
  (BUILDINGS[type] as BuildingDefinition).material;

const about = ({ id, type, x, z, ownerId }: BuildingInstance) => ({
  buildingId: id,
  buildingType: type,
  x,
  z,
  ownerId,
});

/** Hits on targets that were there to be hit when the tick's fighting began. */
function hitEvents({ commanded, units, hits }: TickRecord, events: SimEvent[]): void {
  if (hits.size === 0) return;
  const alive = new Set(commanded.units.filter((u) => u.diedAt === null).map((u) => u.id));
  const unitsById = new Map(units.map((u) => [u.id, u]));
  const buildings = new Map(commanded.buildings.map((b) => [b.id, b]));
  for (const { targetId, source, owner } of hits.log) {
    const unit = alive.has(targetId) ? unitsById.get(targetId) : undefined;
    const building = unit ? undefined : buildings.get(targetId);
    const target = unit ?? building;
    if (!target) continue;
    events.push({
      kind: 'hit',
      targetId,
      target: unit ? 'unit' : 'building',
      x: target.x,
      z: target.z,
      targetOwner: target.ownerId,
      attackerOwner: owner,
      source,
      material: unit ? UNITS[unit.type].material : materialOf((building as BuildingInstance).type),
    });
  }
}

/** Where bursting shots came down: they carry no damage of their own. */
function impactEvents({ commanded, units, landed }: TickRecord, events: SimEvent[]): void {
  for (const p of landed) {
    if (p.ammo !== 'rock' && p.ammo !== 'fire') continue;
    // A tower's burst follows its target; a catapult's rock lands where it was aimed.
    const target = p.source ? units.find((u) => u.id === p.targetId) : undefined;
    const at = target ?? p.aim ?? commanded.buildings.find((b) => b.id === p.targetId);
    if (at) {
      events.push({ kind: 'impact', x: at.x, z: at.z, attackerOwner: p.ownerId, weapon: p.ammo });
    }
  }
}

function deathEvents({ commanded, units, deaths }: TickRecord, events: SimEvent[]): void {
  // Every death of the tick, also those that no blow caused (a worker in a falling building).
  for (const unit of units) {
    if (unit.diedAt !== commanded.tick) continue;
    events.push({
      kind: 'death',
      unitId: unit.id,
      unitType: unit.type,
      x: unit.x,
      z: unit.z,
      ownerId: unit.ownerId,
      killerOwner: deaths.find((d) => d.victim.id === unit.id)?.killer ?? null,
      material: UNITS[unit.type].material,
    });
  }
}

function buildingEvents({ before, after }: TickRecord, events: SimEvent[]): void {
  if (after.ruins !== before.ruins) {
    const known = new Set(before.ruins.map((r) => r.id));
    for (const ruin of after.ruins) {
      if (known.has(ruin.id)) continue;
      events.push({
        kind: 'destroyed',
        buildingId: ruin.id,
        buildingType: ruin.type,
        x: ruin.x,
        z: ruin.z,
        ownerId: ruin.ownerId,
        material: materialOf(ruin.type),
      });
    }
  }
  if (after.buildings === before.buildings) return;
  const earlier = new Map(before.buildings.map((b) => [b.id, b]));
  for (const building of after.buildings) {
    const was = earlier.get(building.id);
    if (was === building) continue;
    if (!was) {
      if (building.status === 'construction') {
        events.push({ kind: 'siteStarted', ...about(building) });
      }
    } else if (was.status === 'construction' && building.status === 'complete') {
      events.push({ kind: 'built', ...about(building) });
    } else if (was.type !== building.type) {
      events.push({ kind: 'upgraded', ...about(building) });
    }
  }
}

/** Shrines that changed hands: taken by someone, or lost by their holder. */
function shrineEvents({ before, after }: TickRecord, events: SimEvent[]): void {
  if (after.shrines === before.shrines) return;
  for (const [id, shrine] of Object.entries(after.shrines)) {
    const previous = before.shrines[Number(id)]?.owner ?? null;
    if (shrine.owner === previous) continue;
    const building = after.buildings.find((b) => b.id === Number(id));
    if (!building) continue;
    events.push({
      kind: 'shrineTaken',
      buildingId: building.id,
      buildingType: building.type,
      ownerId: shrine.owner,
      x: building.x,
      z: building.z,
      previous,
    });
  }
}

function heroEvents({ before, after }: TickRecord, events: SimEvent[]): void {
  const levels = new Map<number, number>();
  for (const u of before.units) if (u.hero) levels.set(u.id, u.hero.level);
  for (const unit of after.units) {
    const was = levels.get(unit.id);
    if (!unit.hero || was === undefined || unit.hero.level <= was) continue;
    if (!isHeroId(unit.type) || unit.ownerId === null) continue;
    events.push({
      kind: 'levelUp',
      unitId: unit.id,
      hero: unit.type,
      ownerId: unit.ownerId,
      x: unit.x,
      z: unit.z,
      level: unit.hero.level,
    });
  }
  if (after.graves === before.graves) return;
  const lay = new Set(before.graves.map((g) => g.id));
  const lie = new Set(after.graves.map((g) => g.id));
  for (const grave of after.graves) {
    if (lay.has(grave.id)) continue;
    const { id: unitId, hero, ownerId, x, z } = grave;
    events.push({ kind: 'heroFell', unitId, hero, ownerId, x, z });
  }
  for (const grave of before.graves) {
    if (lie.has(grave.id)) continue;
    const { id: unitId, hero, ownerId } = grave;
    const { x, z } = after.units.find((u) => u.id === unitId) ?? grave;
    events.push({ kind: 'heroRevived', unitId, hero, ownerId, x, z });
  }
}

/** The cave's announcements: the ground trembling, the dragon waking, sleeping and dying. */
function caveEvents(
  world: SimWorld,
  before: GameState['cave'],
  after: GameState['cave'],
  events: SimEvent[],
): void {
  if (!before || !after) return;
  if (!before.trembling && after.trembling) events.push({ kind: 'caveTremble' });
  const was = before.dragon.mode;
  const now = after.dragon;
  if (was === now.mode) return;
  const lair = world.cave?.lair ?? { x: 0, z: 0 };
  if (now.mode === 'awake') {
    events.push({ kind: 'dragonWakes', x: lair.x, z: lair.z, target: now.target });
  } else if (now.mode === 'asleep') events.push({ kind: 'dragonSleeps' });
  else if (now.mode === 'slain') events.push({ kind: 'dragonSlain', by: now.by });
  // A dragon woken with nobody to hunt goes straight home: it still woke.
  else if (now.mode === 'returning' && was === 'asleep') {
    events.push({ kind: 'dragonWakes', x: lair.x, z: lair.z, target: null });
  }
}

function worldEvents(world: SimWorld, record: TickRecord, events: SimEvent[]): void {
  const { before, after } = record;
  if (after.resourceNodes !== before.resourceNodes) {
    for (const [key, amount] of Object.entries(after.resourceNodes)) {
      const nodeId = Number(key);
      if (amount !== 0 || before.resourceNodes[nodeId] === 0) continue;
      const node = world.decorations[nodeId];
      if (node)
        events.push({ kind: 'nodeDepleted', nodeId, node: node.kind, x: node.x, z: node.z });
    }
  }
  if (after.mission !== before.mission) {
    for (const trigger of triggersOf(world.map)) {
      const fired = after.mission.fired[trigger.id];
      if (fired === before.mission.fired[trigger.id]) continue;
      if (trigger.actions.some((a) => a.type === 'wave')) {
        events.push({ kind: 'wave', triggerId: trigger.id });
      }
    }
  }
  caveEvents(world, before.cave, after.cave, events);
  if (after.outcome !== before.outcome) {
    for (const [ownerId, outcome] of Object.entries(after.outcome)) {
      if (!before.outcome[ownerId]) {
        events.push({ kind: 'decided', ownerId, result: outcome.result });
      }
    }
  }
}

/**
 * The events of one tick, in a fixed order by kind and then by the order of the state:
 * the same tick gives the same list on every machine. Hits come from the tick's log of
 * damage dealt (every source has to name itself there); everything else is told from
 * what the tick changed, so no rule that changes it can forget to report it.
 */
export function collectEvents(world: SimWorld, record: TickRecord): SimEvent[] {
  const events: SimEvent[] = [];
  const { commanded, after, released, trained, researched } = record;
  for (const p of released) {
    events.push({
      kind: 'shot',
      attackerId: p.attackerId,
      attackerOwner: p.ownerId,
      x: p.fromX,
      z: p.fromZ,
      weapon: p.ammo,
    });
  }
  impactEvents(record, events);
  for (const cast of after.casts) {
    if (cast.tick !== commanded.tick) continue;
    const { casterId, ownerId, ability, x, z } = cast;
    events.push({ kind: 'cast', casterId, ownerId, ability, x, z });
  }
  hitEvents(record, events);
  deathEvents(record, events);
  buildingEvents(record, events);
  for (const { unit } of trained) {
    const { id: unitId, type: unitType, x, z } = unit;
    events.push({ kind: 'trained', unitId, unitType, ownerId: unit.ownerId as string, x, z });
  }
  for (const { player, tech } of researched) {
    events.push({ kind: 'researched', tech, ownerId: player });
  }
  heroEvents(record, events);
  shrineEvents(record, events);
  worldEvents(world, record, events);
  return events;
}
