/**
 * Computer players on The Deep (C.7). They know nothing of the cave: they never mine its ore,
 * never make noise, never wake its dragon. They do march through it: the way from one corner
 * start to the opposite one is shortest through the mountain (in at one ramp, across the
 * floor, out at the other), so their armies meet the orcs on that road and fight them like
 * any monsters; that is what this file records, not something it forbids.
 */
import { SKIRMISH_SETTLEMENT, THE_DEEP_MAP } from '@roe/game-data';
import { caveZoneAt, resolveCave, SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { report } from '../test/bench.js';
import { isAlive } from '../state/units.js';
import { stepGame } from '../tick/stepGame.js';

const cave = resolveCave(THE_DEEP_MAP);
if (!cave) throw new Error('no cave');

function play(seed: number, minutes: number) {
  const setup: MatchSetup = {
    seed,
    seats: [
      {
        player: 'ai-1',
        slot: 0,
        team: 1,
        color: 'blue',
        controller: { kind: 'ai', difficulty: 'normal', personality: 'balanced' },
      },
      {
        player: 'ai-2',
        slot: 1,
        team: 2,
        color: 'red',
        controller: { kind: 'ai', difficulty: 'normal', personality: 'aggressive' },
      },
    ],
  };
  const { world, state: first } = createMatch(THE_DEEP_MAP, SKIRMISH_SETTLEMENT, setup);
  const ctx = createSimContext(world, first);
  let state = first;
  const caveUnits = (u: { x: number; z: number }) => caveZoneAt(cave as never, u.x, u.z);
  const orcs = first.units.filter((u) => u.type.startsWith('orc')).length;
  let onFloor = 0;
  let peakNoise = 0;
  let throatTicks = 0;
  for (let tick = 0; tick < minutes * 60 * SIMULATION_TICK_RATE; tick++) {
    state = stepGame(ctx, state).state;
    if (tick % 10 !== 0) continue;
    for (const u of state.units) {
      if (u.ownerId === MONSTER_PLAYER || !isAlive(u)) continue;
      const zone = caveUnits(u);
      if (zone === 'floor') onFloor++;
      else if (zone === 'throat') throatTicks++;
    }
    peakNoise = Math.max(peakNoise, state.cave?.noise ?? 0);
    if (Object.keys(state.outcome).length > 0) break;
  }
  const mines = state.buildings.filter(
    (b) => caveZoneAt(cave as never, b.x, b.z) === 'floor',
  ).length;
  return {
    onFloor,
    throatTicks,
    peakNoise,
    mines,
    dragon: state.cave?.dragon.mode,
    orcsLeft: state.units.filter((u) => u.type.startsWith('orc') && isAlive(u)).length,
    orcs,
    ticks: state.tick,
    decided: Object.keys(state.outcome).length > 0,
  };
}

describe('computer players on The Deep', () => {
  it.each([1, 2])(
    'never mine the cave or wake its dragon, though they march through it (seed %i)',
    (seed) => {
      const result = play(seed, 40);
      expect(result.mines).toBe(0);
      expect(result.peakNoise).toBe(0);
      expect(result.dragon).toBe('asleep');
      report(`seed ${seed}: ${JSON.stringify(result)}`);
    },
    240_000,
  );
});
