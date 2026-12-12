/**
 * What an awake dragon does to a base, as relations measured in simulated fights (the
 * numbers in game-data can still be tuned). It is a boss to be beaten, not a way to lose
 * a match: left alone it wrecks a few outlying buildings and then goes home (the rampage
 * is capped), and an army that goes out to meet it, with the heroes and about a dozen
 * soldiers, kills it.
 */
import { attackOf, SKIRMISH_SETTLEMENT, THE_DEEP_MAP, UNITS } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import type { Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { isAlive } from '../state/units.js';
import { stepGame } from '../tick/stepGame.js';
import { buildingMaxHealth } from '../combat/buildings.js';
import { createWorld } from '../world/createWorld.js';

const world = createWorld(THE_DEEP_MAP, SKIRMISH_SETTLEMENT);

interface Outcome {
  dragon: NonNullable<GameState['cave']>['dragon']['mode'];
  dragonHealth: number;
  hallDamage: number;
  hallStands: boolean;
  defeated: boolean;
}

/** Alice (north-west) draws the dragon with a lot of noise; she has `soldiers` and may answer it. */
function rampage(options: { soldiers: number; respond: boolean; alone?: boolean }): Outcome {
  const initial = createInitialState(world, { owner: 'alice', players: ['bob'] });
  const ctx = createSimContext(world, initial, { dev: true });
  let state: GameState = options.alone
    ? { ...initial, units: initial.units.filter((u) => u.ownerId !== 'alice') }
    : initial;
  const step = (...commands: Command[]) => {
    state = stepGame(
      ctx,
      state,
      commands.map((command) => ({ issuer: 'alice', command })),
    ).state;
  };
  const hall = state.buildings.find((b) => b.type === 'townHall' && b.ownerId === 'alice');
  if (!hall) throw new Error('no Town Hall');
  const { soldiers } = options;
  if (soldiers > 0) {
    step(
      {
        type: 'debugSpawn',
        unit: 'swordsman',
        count: Math.ceil(soldiers / 2),
        x: hall.x + 8,
        z: hall.z + 8,
      },
      {
        type: 'debugSpawn',
        unit: 'archer',
        count: Math.floor(soldiers / 2),
        x: hall.x + 10,
        z: hall.z + 8,
      },
    );
  }
  step({ type: 'debugNoise', amount: 30_000 });
  let woke = false;
  for (let tick = 0; tick < 6000; tick++) {
    const cave = state.cave as NonNullable<GameState['cave']>;
    const dragon = state.units.find((u) => u.id === cave.dragonId);
    if (cave.dragon.mode === 'awake') woke = true;
    if (cave.dragon.mode === 'slain' || (woke && cave.dragon.mode === 'asleep')) break;
    // The player answers once the dragon is near, every two seconds.
    if (options.respond && dragon && cave.dragon.mode === 'awake' && tick % 20 === 0) {
      if (Math.hypot(dragon.x - hall.x, dragon.z - hall.z) < 45) {
        const army = state.units.filter(
          (u) => u.ownerId === 'alice' && isAlive(u) && attackOf(u.type) !== undefined,
        );
        step({ type: 'attackMove', unitIds: army.map((u) => u.id), x: dragon.x, z: dragon.z });
        continue;
      }
    }
    step();
  }
  const cave = state.cave as NonNullable<GameState['cave']>;
  const standing = state.buildings.find((b) => b.id === hall.id);
  return {
    dragon: cave.dragon.mode,
    dragonHealth: state.units.find((u) => u.id === cave.dragonId)?.health ?? 0,
    hallDamage:
      (state.buildingDamage[hall.id] ?? 0) / buildingMaxHealth(state.research, hall, undefined),
    hallStands: standing !== undefined,
    defeated: state.outcome.alice !== undefined,
  };
}

describe('a dragon let out of its cave', () => {
  it('wrecks a little of an undefended base and goes home: one rampage does not end a match', () => {
    const result = rampage({ soldiers: 0, respond: false, alone: true });
    expect(result).toMatchObject({ dragon: 'asleep', hallStands: true, defeated: false });
    expect(result.hallDamage).toBeLessThan(0.25);
    // Nobody hurt it, and it has healed in its lair by the time it sleeps again.
    expect(result.dragonHealth).toBe(UNITS.dragon.combat.health);
  }, 120_000);

  it('survives the heroes and a handful of soldiers, and is slain by the heroes with about twelve', () => {
    const handful = rampage({ soldiers: 4, respond: true });
    expect(handful.dragon).toBe('asleep');
    const twelve = rampage({ soldiers: 12, respond: true });
    expect(twelve).toMatchObject({ dragon: 'slain', dragonHealth: 0, hallStands: true });
  }, 240_000);
});
