/**
 * What stat upgrades cost in the combat hot path: a fixed battle, timed over several
 * runs (reported, loosely bounded). The fingerprint of the final state tells whether a
 * change to the stat lookups changed how the battle goes.
 */
import { TECH_IDS, type BuildingId, type TechId, type UnitKind } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import type { Command, IssuedCommand } from '../commands/types.js';
import { createSimContext, syncContext } from '../context/simContext.js';
import { createInitialState, type BuildingInstance, type GameState } from '../state/gameState.js';
import { play, setupOf } from '../test/aiMatch.js';
import { now, report } from '../test/bench.js';
import { FLAT_MAP, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';

const TICKS = 600;
const RUNS = 5;

function fingerprint(value: unknown): number {
  const text = JSON.stringify(value);
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return hash;
}

function battle(research: readonly TechId[]) {
  const world = createWorld(FLAT_MAP, { ...TOWN, startingSerfs: 0 });
  let state: GameState = createInitialState(world, { owner: 'alice', research });
  const ctx = createSimContext(world, state, { dev: true, visions: ['alice', 'bob'] });
  const step = (commands: IssuedCommand[] = []) => {
    state = stepGame(ctx, state, commands).state;
  };
  const dev = (command: Command) => step([{ issuer: 'alice', command }]);
  // Bob researches the same, so both sides are upgraded.
  const mine = state.research.alice;
  if (mine) state = { ...state, research: { ...state.research, bob: mine } };

  // Towers and a wall line on both sides of the field the armies cross.
  let id = state.nextEntityId;
  const built: BuildingInstance[] = [];
  const add = (type: BuildingId, x: number, z: number, ownerId: string) =>
    built.push({ id: id++, type, x, z, rotation: 0, ownerId, status: 'complete' });
  for (const [owner, z] of [
    ['alice', 14],
    ['bob', 46],
  ] as const) {
    for (const x of [-30, -14, 14, 30]) add('stoneTower', x, z, owner);
    for (let x = -44; x <= -36; x += 2) add('palisade', x, z, owner);
  }
  state = { ...state, buildings: [...state.buildings, ...built], nextEntityId: id };
  syncContext(ctx, state);

  const kinds: UnitKind[] = ['swordsman', 'spearman', 'archer'];
  for (const [owner, z] of [
    ['alice', 20],
    ['bob', 40],
  ] as const) {
    for (let i = 0; i < 10; i++) {
      dev({
        type: 'debugSpawn',
        unit: kinds[i % 3] as UnitKind,
        count: 15,
        x: -30 + i * 7,
        z,
        owner,
      });
    }
  }
  for (const [owner, goal] of [
    ['alice', 40],
    ['bob', 20],
  ] as const) {
    const unitIds = state.units.filter((u) => u.ownerId === owner).map((u) => u.id);
    step([{ issuer: owner, command: { type: 'attackMove', unitIds, x: 0, z: goal } }]);
  }

  const times: number[] = [];
  for (let tick = 0; tick < TICKS; tick++) {
    const start = now();
    step();
    times.push(now() - start);
  }
  // Research is left out: it is what differs between the two cases.
  const hash = fingerprint([state.units, state.buildingDamage, state.buildings.length]);
  return { times, hash, alive: state.units.length };
}

function measure(label: string, research: readonly TechId[]) {
  battle(research); // warm up
  const means: number[] = [];
  const p99s: number[] = [];
  let hash = 0;
  let alive = 0;
  for (let run = 0; run < RUNS; run++) {
    const result = battle(research);
    const sorted = [...result.times].sort((a, b) => a - b);
    means.push(sorted.reduce((sum, t) => sum + t, 0) / sorted.length);
    p99s.push(sorted[Math.floor(sorted.length * 0.99)] ?? 0);
    hash = result.hash;
    alive = result.alive;
  }
  const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(RUNS / 2)] ?? 0;
  report(
    `150 v 150 with towers, ${label}: tick mean ${median(means).toFixed(3)} ms, ` +
      `p99 ${median(p99s).toFixed(2)} ms (median of ${RUNS} runs); ` +
      `fingerprint ${hash}, ${alive} units left`,
  );
  return median(means);
}

/** Twelve minutes of three computer players: villagers at work, then their first fights. */
function economy() {
  const match = play(
    setupOf([
      ['normal', 'balanced'],
      ['normal', 'aggressive'],
      ['normal', 'defensive'],
    ]),
  );
  const ticks = 12 * 60 * 10;
  const start = now();
  match.run(ticks);
  const mean = (now() - start) / ticks;
  const { units, buildings, stocks } = match.state;
  report(
    `12 min with 3 computer players: tick mean ${mean.toFixed(3)} ms; ` +
      `fingerprint ${fingerprint([units, buildings, stocks])}, ${units.length} units`,
  );
  return mean;
}

describe('performance of stat lookups', () => {
  it('keeps a match with computer players far below a tick’s 100 ms', () => {
    expect(economy()).toBeLessThan(15);
  }, 120_000);

  it('keeps a large battle far below a tick’s 100 ms', () => {
    expect(measure('no research', [])).toBeLessThan(15);
    expect(measure('everything researched', TECH_IDS)).toBeLessThan(15);
  }, 120_000);
});
