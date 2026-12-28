import { WORK_STROKES, type StrokeWork } from '@roe/game-data';
import type { Decoration } from '@roe/shared';
import type { BuildingInstance, UnitInstance } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { animationPhase } from '../render/units/unitWork';
import { strikesInTick, workStrokes, type WorkScene } from './workStrokes';

const WORKS = Object.keys(WORK_STROKES) as StrokeWork[];

describe('strikesInTick', () => {
  it('reports every strike exactly once, on the frame the animation shows it', () => {
    for (const work of WORKS) {
      const { loopFrames, strikeFrames } = WORK_STROKES[work];
      for (const id of [1, 2, 37, 1000]) {
        const ticks = loopFrames * 5;
        const times: number[] = [];
        for (let tick = 0; tick < ticks; tick++) {
          for (const into of strikesInTick(id, work, tick * 3)) times.push(tick * 0.1 + into);
        }
        // Three frames a tick: this many ticks run the loop exactly fifteen times.
        expect(times, `${work} ${id}`).toHaveLength(15 * strikeFrames.length);
        // Each falls where the renderer's clip (time + phase, looped) is on a strike frame.
        const loop = loopFrames / 30;
        for (const time of times) {
          const frame = ((time + animationPhase(id, loop)) % loop) * 30;
          const off = Math.min(...strikeFrames.map((s) => Math.abs(frame - s)));
          expect(off).toBeLessThan(0.001);
        }
      }
    }
  });
});

const unit = (id: number, task: UnitInstance['task'], over: Partial<UnitInstance> = {}) =>
  ({
    id,
    type: 'serf',
    ownerId: 'me',
    x: 0,
    z: 0,
    activity: 'working',
    task,
    ...over,
  }) as UnitInstance;

const DECORATIONS = [
  { id: 0, kind: 'tree' },
  { id: 1, kind: 'rock' },
] as unknown as Decoration[];

const sounds = (units: UnitInstance[], over: Partial<WorkScene> = {}) => {
  const heard = new Set<string>();
  const scene: WorkScene = {
    units,
    buildings: [],
    decorations: DECORATIONS,
    perceives: () => true,
    ...over,
  };
  for (let tick = 0; tick < 120; tick++) {
    for (const wanted of workStrokes(scene, tick * 3)) heard.add(wanted.sound);
  }
  return [...heard].sort();
};

describe('workStrokes', () => {
  const gather = (nodeId: number) => ({ kind: 'gather', nodeId }) as UnitInstance['task'];
  const build = { kind: 'build', siteId: 9, slot: 0 } as UnitInstance['task'];

  it('sounds like what the unit is doing', () => {
    expect(sounds([unit(1, gather(0))])).toEqual(['axeChop']);
    expect(sounds([unit(2, gather(1))])).toEqual(['pickStone']);
    expect(sounds([unit(3, build)])).toEqual(['hammerBuild']);
  });

  it('has no sound for reaping yet', () => {
    const reap = { kind: 'work', buildingId: 5, phase: 'harvesting', target: 0, progress: 0 };
    expect(sounds([unit(1, reap as UnitInstance['task'])])).toEqual([]);
  });

  it('is silent for those not working, or not perceived', () => {
    expect(sounds([unit(1, gather(0), { activity: 'walking' })])).toEqual([]);
    expect(sounds([unit(1, gather(0))], { perceives: () => false })).toEqual([]);
  });

  it('picks at the quarry and never hammers for a worker', () => {
    const processing = (buildingId: number) =>
      ({ kind: 'work', buildingId, phase: 'processing', target: 0, progress: 0 }) as const;
    const buildings = [
      { id: 6, type: 'quarry' },
      { id: 7, type: 'lumbermill' },
    ] as BuildingInstance[];
    expect(sounds([unit(1, processing(6))], { buildings })).toEqual(['pickStone']);
    expect(sounds([unit(1, processing(7))], { buildings })).toEqual([]);
  });

  it('is silent for workers inside their building, and for sowing', () => {
    const mill = { id: 5, type: 'mill' } as BuildingInstance;
    const at = (phase: 'processing' | 'sowing') =>
      ({ kind: 'work', buildingId: 5, phase, target: 0, progress: 0 }) as UnitInstance['task'];
    expect(sounds([unit(1, at('processing'))], { buildings: [mill] })).toEqual([]);
    expect(sounds([unit(1, at('sowing'))])).toEqual([]);
  });
});
