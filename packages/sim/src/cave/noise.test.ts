import {
  CAVE_RULES,
  SKIRMISH_SETTLEMENT,
  STARTING_RESOURCES,
  THE_DEEP_MAP,
  type BuildingId,
} from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { createInitialState, type BuildingInstance, type GameState } from '../state/gameState.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';
const world = createWorld(THE_DEEP_MAP, SKIRMISH_SETTLEMENT);
const SPOTS: { b: BuildingId; x: number; z: number; s: [number, number] }[] = [
  { b: 'ironMine', x: 26, z: 2, s: [18, 1] },
  { b: 'ironMine', x: -2, z: -26, s: [-1, -18] },
  { b: 'goldMine', x: -26, z: -2, s: [-18, -1] },
  { b: 'goldMine', x: 2, z: 26, s: [1, 18] },
];
/** Working cave mines, each with a storehouse beside it and a worker with plenty of food. */
function digging(n: number) {
  const initial = createInitialState(world, {
    owner: 'alice',
    players: ['bob'],
    resources: { ...STARTING_RESOURCES, food: 2000 },
  });
  let id = initial.nextEntityId;
  const added: BuildingInstance[] = [];
  for (const spot of SPOTS.slice(0, n)) {
    const at = (type: BuildingId, x: number, z: number): BuildingInstance => ({
      id: id++,
      type,
      x,
      z,
      rotation: 0,
      ownerId: 'alice',
      status: 'complete',
    });
    added.push(at(spot.b, spot.x, spot.z), at('storehouse', spot.s[0], spot.s[1]));
  }
  // The orcs that guard the ore are beaten already; the dragon sleeps.
  const state: GameState = {
    ...initial,
    buildings: [...initial.buildings, ...added],
    nextEntityId: id,
    units: initial.units.filter((u) => !u.type.startsWith('orc')),
  };
  return { state, ctx: createSimContext(world, state) };
}

/** How the noise goes with `n` mines at work: its highest value, and the tick the dragon woke. */
function measure(n: number) {
  const { state: start, ctx } = digging(n);
  let state = start;
  let peak = 0;
  for (let tick = 0; tick < 4000; tick++) {
    state = stepGame(ctx, state).state;
    const cave = state.cave as NonNullable<GameState['cave']>;
    peak = Math.max(peak, cave.noise);
    if (cave.dragon.mode !== 'asleep') return { peak, wokeAfter: tick / 10 };
  }
  return { peak, wokeAfter: null };
}

describe('how much digging wakes the dragon', () => {
  const results = Object.fromEntries([1, 2, 3, 4].map((n) => [n, measure(n)]));

  it('lets one or two mines work as long as they like, though the ground trembles at two', () => {
    expect(results[1]?.wokeAfter).toBeNull();
    expect(results[2]?.wokeAfter).toBeNull();
    expect(results[1]?.peak).toBeLessThan(CAVE_RULES.tremble);
    expect(results[2]?.peak).toBeGreaterThan(CAVE_RULES.tremble);
    expect(results[2]?.peak).toBeLessThan(CAVE_RULES.wake);
  });

  it('wakes it in about a minute with three mines and about half a minute with four', () => {
    expect(results[3]?.wokeAfter).toBeGreaterThan(30);
    expect(results[3]?.wokeAfter).toBeLessThan(70);
    expect(results[4]?.wokeAfter).toBeGreaterThan(20);
    expect(results[4]?.wokeAfter).toBeLessThan(40);
  });
});
