import {
  SIMULATION_TICK_RATE,
  type EntityId,
  type MapDefinition,
  type ObjectiveDefinition,
  type TriggerAction,
  type TriggerDefinition,
} from '@roe/shared';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { sendWave, sendWavesToHalls } from '../combat/waves.js';
import type { NavGrid } from '../nav/navGrid.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import { isAlive, type UnitInstance } from '../state/units.js';

/** How far the mission has got: plain data in `GameState.mission`. */
export interface MissionState {
  /** The tick each fired trigger (by id) last fired on; absent: it hasn't. */
  readonly fired: Readonly<Record<string, number>>;
}

export const FRESH_MISSION: MissionState = { fired: {} };

export const triggersOf = (map: MapDefinition): readonly TriggerDefinition[] =>
  map.mission?.triggers ?? [];

/** The tick a trigger's time comes. */
export const triggerTick = (trigger: TriggerDefinition) =>
  Math.round(trigger.when.at * SIMULATION_TICK_RATE);

/**
 * A neutral raid: a trigger that sends a wave at every start (`perStart`). It is an
 * optional game mode: it runs only in a match whose setup asks for `neutralRaids`.
 */
const isNeutralRaid = (trigger: TriggerDefinition) =>
  trigger.actions.some((action) => action.type === 'wave' && action.perStart !== undefined);

export const hasNeutralRaids = (map: MapDefinition): boolean => triggersOf(map).some(isNeutralRaid);

/** The map as a match without neutral raids plays it (the map itself when it has none). */
export function withoutNeutralRaids(map: MapDefinition): MapDefinition {
  if (!hasNeutralRaids(map)) return map;
  const triggers = triggersOf(map).filter((trigger) => !isNeutralRaid(trigger));
  return { ...map, mission: { ...map.mission, triggers } };
}

const sendsMonsters = (trigger: TriggerDefinition) =>
  trigger.actions.some((action) => action.type === 'wave');

/** Why the map's mission can't be played, or null when it can. */
export function missionIssue(map: MapDefinition): string | null {
  const ids = new Set<string>();
  for (const trigger of triggersOf(map)) {
    if (!trigger.id || ids.has(trigger.id)) {
      return `Trigger ids must be unique: "${trigger.id}"`;
    }
    ids.add(trigger.id);
    if (!Number.isFinite(trigger.when.at) || trigger.when.at < 0) {
      return `Trigger "${trigger.id}" has a bad time`;
    }
    for (const action of trigger.actions) {
      const distance = action.perStart?.distance;
      if (distance !== undefined && !(Number.isFinite(distance) && distance > 0)) {
        return `Trigger "${trigger.id}" has a bad wave distance`;
      }
    }
  }
  return null;
}

/** What actions change: the buildings they see, and the tick's units, appended to. */
interface TriggerWorld {
  buildings: readonly BuildingInstance[];
  units: UnitInstance[];
  nextEntityId: EntityId;
  /** The walkable ground, to keep a wave's spawn point out of water (absent: not checked). */
  nav?: NavGrid;
}

/** Does what `action` says; returns the next free entity id. */
function runAction(action: TriggerAction, world: TriggerWorld): EntityId {
  switch (action.type) {
    case 'wave':
      return action.perStart
        ? sendWavesToHalls(
            action,
            world.buildings,
            world.units,
            world.nextEntityId,
            world.nav ?? null,
          )
        : sendWave(action, world.buildings, world.units, world.nextEntityId);
  }
}

/** Fires `trigger` on `tick`, whether or not its condition holds. */
export function fireTrigger(
  trigger: TriggerDefinition,
  mission: MissionState,
  tick: number,
  world: TriggerWorld,
): { mission: MissionState; nextEntityId: EntityId } {
  let { nextEntityId } = world;
  for (const action of trigger.actions) {
    nextEntityId = runAction(action, { ...world, nextEntityId });
  }
  return { mission: { fired: { ...mission.fired, [trigger.id]: tick } }, nextEntityId };
}

/**
 * Fires every trigger that hasn't fired and whose condition holds on `tick`, in the
 * mission's order. Returns the same mission state when none did.
 */
export function runTriggers(
  triggers: readonly TriggerDefinition[],
  mission: MissionState,
  tick: number,
  world: TriggerWorld,
): { mission: MissionState; nextEntityId: EntityId } {
  let result = { mission, nextEntityId: world.nextEntityId };
  for (const trigger of triggers) {
    if (result.mission.fired[trigger.id] !== undefined || triggerTick(trigger) > tick) continue;
    result = fireTrigger(trigger, result.mission, tick, {
      ...world,
      nextEntityId: result.nextEntityId,
    });
  }
  return result;
}

/**
 * The monsters a developer calls for early: the first such trigger that hasn't fired, or,
 * when all have, the one that fired longest ago (so they come round again). Undefined
 * when the mission sends none.
 */
export function nextWaveTrigger(
  triggers: readonly TriggerDefinition[],
  mission: MissionState,
): TriggerDefinition | undefined {
  const firedAt = (trigger: TriggerDefinition) => mission.fired[trigger.id] ?? -1;
  let next: TriggerDefinition | undefined;
  for (const trigger of triggers.filter(sendsMonsters)) {
    if (!next || firedAt(trigger) < firedAt(next)) next = trigger;
  }
  return next;
}

function objectiveDone(objective: ObjectiveDefinition, map: MapDefinition, state: GameState) {
  switch (objective.type) {
    case 'clearMonsters': {
      const waves = triggersOf(map).filter(sendsMonsters);
      // A map without camps or waves has nothing to clear, so it can't be won this way.
      return (
        (map.camps?.length ?? 0) + waves.length > 0 &&
        waves.every((trigger) => state.mission.fired[trigger.id] !== undefined) &&
        !state.units.some((u) => u.ownerId === MONSTER_PLAYER && isAlive(u))
      );
    }
  }
}

/** Whether the mission has objectives and every one is done. */
export function objectivesMet(map: MapDefinition, state: GameState): boolean {
  const objectives = map.mission?.objectives ?? [];
  return objectives.length > 0 && objectives.every((o) => objectiveDone(o, map, state));
}
