/**
 * The pure part of the stuck-unit check (`stuckCheck.ts`): what a unit is according to
 * the simulation, and where that and the picture disagree.
 */
import { BUILDINGS, isSerfKind, isWorkerKind } from '@roe/game-data';
import type { EntityId, PlayerId } from '@roe/shared';
import { isAlive, takesOrders, type GameState, type UnitInstance } from '@roe/sim';

/** What of a drawn unit is compared (`RenderedUnit`). */
export interface Drawn {
  x: number;
  z: number;
  activity: UnitInstance['activity'];
}

/** A drawn unit farther than this from the simulation's is wrong, not interpolating. */
const FAR = 3;

type View = Pick<GameState, 'units' | 'buildings'>;

const buildingName = (state: View, id: EntityId) => {
  const building = state.buildings.find((b) => b.id === id);
  return building
    ? `${BUILDINGS[building.type].name} #${id}, ${building.status}`
    : `building #${id}, gone`;
};

/** One line: the unit's kind, task and activity, and why it can't be selected. */
export function describeUnit(state: View, unit: UnitInstance, player: PlayerId): string {
  const { task } = unit;
  let doing: string = task.kind;
  if (task.kind === 'build' || task.kind === 'deliver') {
    doing += ` (${buildingName(state, task.siteId)})`;
  } else if (task.kind === 'repair') doing += ` (${buildingName(state, task.buildingId)})`;
  else if (task.kind === 'work') {
    doing += ` ${task.phase} (${buildingName(state, task.buildingId)})`;
  }
  const why =
    unit.ownerId !== player
      ? `cannot be selected: belongs to ${unit.ownerId ?? 'nobody'}`
      : !isAlive(unit)
        ? 'cannot be selected: dead'
        : takesOrders(unit)
          ? 'selectable'
          : isWorkerKind(unit.type)
            ? 'cannot be selected: a building’s worker, which takes no orders'
            : 'cannot be selected';
  const at = `${unit.x.toFixed(1)}, ${unit.z.toFixed(1)}`;
  return `${unit.type} #${unit.id} at ${at}: ${unit.activity}, task ${doing}; ${why}`;
}

/**
 * The player's units whose state or picture is not as it should be. Some of these are true
 * for one tick (a builder is let go the tick after its site finishes): report only what
 * lasts (`lasting`).
 */
export function findAnomalies(
  state: View,
  drawn: ReadonlyMap<EntityId, Drawn>,
  player: PlayerId,
): string[] {
  const buildings = new Map(state.buildings.map((b) => [b.id, b]));
  const found: string[] = [];
  for (const unit of state.units) {
    if (unit.ownerId !== player || !isAlive(unit)) continue;
    const { task } = unit;
    if (
      (task.kind === 'build' || task.kind === 'deliver') &&
      buildings.get(task.siteId)?.status !== 'construction'
    ) {
      found.push(`#${unit.id} still has a ${task.kind} task for a site that is not one`);
    }
    if (isSerfKind(unit.type) && unit.activity === 'working') {
      if (task.kind !== 'build' && task.kind !== 'gather' && task.kind !== 'repair') {
        found.push(`#${unit.id} is working with a ${task.kind} task`);
      }
    }
    const picture = drawn.get(unit.id);
    if (!picture) {
      found.push(`#${unit.id} is not drawn`);
      continue;
    }
    if (picture.activity !== unit.activity) {
      found.push(`#${unit.id} is drawn ${picture.activity} but is ${unit.activity}`);
    }
    if (Math.hypot(picture.x - unit.x, picture.z - unit.z) > FAR) {
      found.push(`#${unit.id} is drawn far from where it is`);
    }
  }
  const living = new Set(state.units.map((u) => u.id));
  for (const id of drawn.keys()) {
    if (!living.has(id)) found.push(`#${id} is drawn but no longer exists`);
  }
  return found;
}

/** Keeps what has been found `times` checks in a row; each is returned once. */
export function lasting(times: number) {
  const seen = new Map<string, number>();
  return (found: readonly string[]): string[] => {
    for (const key of seen.keys()) if (!found.includes(key)) seen.delete(key);
    return found.filter((key) => {
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      return count === times;
    });
  };
}
