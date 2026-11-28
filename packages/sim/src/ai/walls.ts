import {
  AI_RULES,
  BUILDINGS,
  gateFor,
  isGate,
  towerOf,
  type AiWallDefinition,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type Vec2 } from '@roe/shared';
import { affords, spend } from './budget.js';
import type { AiProposal, ManagerInput } from './manager.js';
import { canBuild } from './unlocked.js';
import { isDangerous } from './memory.js';
import { distanceSq, within } from './strength.js';

/** A straight wall line to draw: grid points on one of the 8 directions. */
export interface WallLine {
  from: Vec2;
  to: Vec2;
}

/** The nearest even whole number: wall lines are whole segments long. */
const even = (value: number) => 2 * Math.round(value / 2);

/** Where the wall crosses the way to the middle of the map. */
export function wallMiddle(hall: Vec2, wall: AiWallDefinition): Vec2 {
  const step = Math.round(wall.distance / Math.SQRT2);
  return {
    x: Math.round(hall.x) - (Math.sign(hall.x) || 1) * step,
    z: Math.round(hall.z) - (Math.sign(hall.z) || 1) * step,
  };
}

/**
 * A wall across the way from the middle of the map to a Town Hall: a diagonal front and
 * a short flank bent back from each end. It never closes into a ring, so nobody is shut
 * in: attackers have to go around its ends, past the towers, or break through.
 */
export function wallLines(hall: Vec2, wall: AiWallDefinition): WallLine[] {
  const middle = wallMiddle(hall, wall);
  // Toward the middle of the map, along each axis.
  const sx = -(Math.sign(hall.x) || 1);
  const sz = -(Math.sign(hall.z) || 1);
  const half = even(wall.halfFront);
  const flank = even(wall.flank);
  const a = { x: middle.x + sx * half, z: middle.z - sz * half };
  const b = { x: middle.x - sx * half, z: middle.z + sz * half };
  return [
    { from: a, to: b },
    { from: a, to: { x: a.x, z: a.z - sz * flank } },
    { from: b, to: { x: b.x - sx * flank, z: b.z } },
  ];
}

/** A gate stands this close to where the wall crosses the way. */
const GATE_REACH = 6;

/** Makes the segment on the way into a gate, once it stands, so its own can pass. */
function gate(input: ManagerInput, wall: AiWallDefinition, middle: Vec2): AiProposal[] {
  const { knowledge } = input;
  const to = gateFor(wall.building);
  if (!to) return [];
  if (knowledge.buildings.some((b) => isGate(b.type) && within(b, middle, GATE_REACH))) return [];
  const segment = knowledge.buildings
    .filter(
      (b) =>
        b.type === wall.building &&
        b.status === 'complete' &&
        !knowledge.buildingDamage[b.id] &&
        within(b, middle, GATE_REACH),
    )
    .sort((a, b) => distanceSq(a, middle) - distanceSq(b, middle) || a.id - b.id)[0];
  if (!segment || !affords(input.budget, BUILDINGS[to].cost)) return [];
  spend(input.budget, BUILDINGS[to].cost);
  return [{ command: { type: 'makeGate', segmentId: segment.id }, note: 'make a gate' }];
}

/**
 * The walls of a personality that builds them: once it has its first towers, one line at
 * a time whenever it can spare the material, then a gate on the way through. It looks
 * again every `wallCheckSeconds`, so segments broken in a fight are built again.
 */
export function manageWalls(input: ManagerInput): {
  proposals: AiProposal[];
  checkedAt: number | null;
} {
  const { knowledge, memory, personality } = input;
  const wall = personality.wall;
  const hall = knowledge.townHall;
  const unchanged = { proposals: [], checkedAt: memory.wallCheckedAt };
  if (!wall || !hall || !canBuild(knowledge, wall.building)) return unchanged;
  const every = AI_RULES.wallCheckSeconds * SIMULATION_TICK_RATE;
  if (memory.wallCheckedAt !== null && knowledge.tick < memory.wallCheckedAt + every) {
    return unchanged;
  }
  const towers = knowledge.buildings.filter((b) => towerOf(b.type) !== undefined).length;
  if (towers < wall.afterTowers) return unchanged;
  const middle = wallMiddle(hall, wall);
  if (isDangerous(memory, middle)) return unchanged;

  const proposals = gate(input, wall, middle);
  const cost = BUILDINGS[wall.building].cost as Partial<Record<'wood' | 'stone', number>>;
  const spares = (segments: number) =>
    (['wood', 'stone'] as const).every(
      (id) => !cost[id] || input.budget[id] >= cost[id] * segments + personality.reserve[id] * 0.5,
    );
  // Planning a line floods the whole map twice: not worth it without the material.
  for (const line of spares(1) ? wallLines(hall, wall) : []) {
    const room = knowledge.wallRoom(wall.building, line.from, line.to);
    if (room === 0) continue;
    // A few segments at a time at least, with its reserve left over.
    if (!spares(Math.min(room, AI_RULES.wallBatch))) break;
    for (const id of ['wood', 'stone'] as const) {
      input.budget[id] = Math.max(0, input.budget[id] - (cost[id] ?? 0) * room);
    }
    proposals.push({
      command: { type: 'placeWall', building: wall.building, ...line },
      note: 'draw a wall',
    });
    break;
  }
  return { proposals, checkedAt: knowledge.tick };
}
