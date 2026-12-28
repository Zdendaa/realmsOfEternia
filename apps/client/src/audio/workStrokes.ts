import { WORK_FRAME_RATE, WORK_STROKES, type StrokeWork } from '@roe/game-data';
import { SIMULATION_TICK_RATE, type Decoration, type EntityId } from '@roe/shared';
import type { BuildingInstance, UnitInstance } from '@roe/sim';
import { isInside, PHASE_SECONDS_PER_ID, workOf } from '../render/units/unitWork';
import type { Wanted } from './mix/plan';

/**
 * Chopping, picking, hammering and reaping aren't simulation events (hundreds of
 * villagers would flood a network): they are told once per tick from what the units are
 * doing, on the frame their animation's tool strikes.
 */

/** Everything is counted in tenths of an animation frame, so in whole numbers. */
const TENTHS = 10;
const FRAMES_PER_TICK = WORK_FRAME_RATE / SIMULATION_TICK_RATE;
const PHASE_TENTHS_PER_ID = Math.round(PHASE_SECONDS_PER_ID * WORK_FRAME_RATE * TENTHS);

const mod = (value: number, by: number) => ((value % by) + by) % by;

/**
 * The strikes of one unit's animation within the tick that starts `startFrame` frames
 * into the animation clock: how many seconds into the tick each falls. Over successive
 * ticks every strike is reported exactly once.
 */
export function strikesInTick(id: EntityId, work: StrokeWork, startFrame: number): number[] {
  const { loopFrames, strikeFrames } = WORK_STROKES[work];
  const loop = loopFrames * TENTHS;
  const now = startFrame * TENTHS + mod(id * PHASE_TENTHS_PER_ID, loop);
  const found: number[] = [];
  for (const frame of strikeFrames) {
    const ahead = mod(frame * TENTHS - now, loop);
    if (ahead < FRAMES_PER_TICK * TENTHS) found.push(ahead / (WORK_FRAME_RATE * TENTHS));
  }
  return found;
}

export interface WorkScene {
  units: readonly UnitInstance[];
  buildings: readonly BuildingInstance[];
  decorations: readonly Decoration[];
  /** Whether the listener may know of this unit: their side's, or in sight (fog). */
  perceives: (unit: UnitInstance) => boolean;
}

/** The strokes heard in one tick. `delay`: seconds into the tick. */
export function workStrokes(scene: WorkScene, startFrame: number): Wanted[] {
  let buildings: Map<EntityId, BuildingInstance> | null = null;
  const wanted: Wanted[] = [];
  for (const unit of scene.units) {
    if (unit.activity !== 'working' || !scene.perceives(unit)) continue;
    buildings ??= new Map(scene.buildings.map((b) => [b.id, b]));
    const work = workOf(unit, scene.decorations, buildings);
    // Sowing has no blow.
    if (work === 'sow') continue;
    const { sound } = WORK_STROKES[work];
    if (!sound) continue;
    const strikes = strikesInTick(unit.id, work, startFrame);
    if (strikes.length === 0) continue;
    // Millers, bakers and miners work out of sight, inside.
    if (isInside(unit, buildings)) continue;
    for (const delay of strikes) {
      wanted.push({ sound, at: { x: unit.x, z: unit.z }, delay });
    }
  }
  return wanted;
}
