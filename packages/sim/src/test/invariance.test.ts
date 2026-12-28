/**
 * The invariance gate for Phase 9c (see docs/phase-9c-plan.md): the maps that exist play
 * out bit for bit as they did before the cave work. Each case plays a fixed match and
 * pins `hashState` at a few ticks, recorded at the commit before the cave work started
 * (after F.4). Re-recorded once for the Humans' starting ore (a person's seat starts with
 * 8 iron and 5 more gold; the computer seats are untouched) and once for the skeleton waves of Four
 * Corners and Shrine Isles (D.2: only the checkpoint at minute 20 moves; the first wave is at 12), and once when
 * the waves' growth was halved (the same checkpoint), and once when the waves became optional
 * (off by default: the minute-20 numbers without them; with them, the old ones, below).
 *
 * A failure means a change reached a map it should not touch. Don't update the numbers to
 * make it pass: find what leaked. Update them only for a change meant to alter these maps
 * (a balance change, say), and say so in the commit.
 */
import {
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  SHRINE_ISLES_MAP,
  type AiDifficultyId,
  type AiPersonalityId,
} from '@roe/game-data';
import type { MapDefinition } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { hashState } from '../save/hash.js';
import type { GameState } from '../state/gameState.js';
import { stepGame } from '../tick/stepGame.js';
import { setupOf } from './aiMatch.js';

/** Hash of the state after this many ticks played. */
type Checkpoints = Readonly<Record<number, string>>;

function hashesAt(
  map: MapDefinition,
  settlement: typeof SKIRMISH_SETTLEMENT,
  setup: MatchSetup,
  ticks: readonly number[],
): Checkpoints {
  const { world, state: first } = createMatch(map, settlement, setup);
  const ctx = createSimContext(world, first);
  let state: GameState = first;
  const hashes: Record<number, string> = {};
  for (let tick = 1; tick <= Math.max(...ticks); tick++) {
    state = stepGame(ctx, state).state;
    if (ticks.includes(tick)) hashes[tick] = hashState(state);
  }
  return hashes;
}

const AI: readonly (readonly [AiDifficultyId, AiPersonalityId])[] = [
  ['normal', 'balanced'],
  ['normal', 'aggressive'],
  ['hard', 'defensive'],
];

describe('maps without caves play as they did before the cave work', () => {
  it('the prototype map: camps, and the skeleton wave at eight minutes', () => {
    const setup: MatchSetup = {
      seed: 5,
      seats: [{ player: 'human', slot: 0, team: 1, color: 'blue', controller: { kind: 'human' } }],
    };
    expect(hashesAt(PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT, setup, [1, 600, 5400])).toEqual({
      1: '10af2bd906db10',
      600: 'db00559f092b2',
      5400: '1f77ee18e8d182',
    });
  }, 120_000);

  it('Four Corners: three computer players', () => {
    const ticks = [1, 600, 4000, 12000];
    expect(hashesAt(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, setupOf(AI, 5), ticks)).toEqual({
      1: '1142a0db1c2130',
      600: '1d62638efd2e8f',
      4000: 'c466dd260319f',
      12000: '81314aacdf807',
    });
  }, 300_000);

  it('Shrine Isles: three computer players', () => {
    const ticks = [1, 600, 4000, 12000];
    expect(hashesAt(SHRINE_ISLES_MAP, SKIRMISH_SETTLEMENT, setupOf(AI, 5), ticks)).toEqual({
      1: 'd311e699e7bcd',
      600: '1227562a99f29d',
      4000: '5bedb86b2c492',
      12000: '1b495850a1f999',
    });
  }, 300_000);

  // The same matches with the optional waves, as these maps played while the waves were fixed.
  it.each([
    ['Four Corners', SKIRMISH_MAP, '14a534db7ed499'],
    ['Shrine Isles', SHRINE_ISLES_MAP, '1e2bf4e9fd4a77'],
  ] as const)(
    '%s with neutral raids',
    (_name, map, hash) => {
      const setup = { ...setupOf(AI, 5), neutralRaids: true };
      expect(hashesAt(map, SKIRMISH_SETTLEMENT, setup, [12000])).toEqual({ 12000: hash });
    },
    300_000,
  );
});
