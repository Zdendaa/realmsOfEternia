/**
 * The invariance gate for Phase 9c (see docs/phase-9c-plan.md): the maps that exist play
 * out bit for bit as they did before the cave work. Each case plays a fixed match and
 * pins `hashState` at a few ticks, recorded at the commit before the cave work started
 * (after F.4).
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
      1: 'a4c8179958039',
      600: '111353c37648ed',
      5400: '12b254270ecdbd',
    });
  }, 120_000);

  it('Four Corners: three computer players', () => {
    const ticks = [1, 600, 4000, 12000];
    expect(hashesAt(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, setupOf(AI, 5), ticks)).toEqual({
      1: 'dab1ab581b29c',
      600: '103dc305b1a47a',
      4000: '14ceabdd29bbe5',
      12000: '192563f84b12c5',
    });
  }, 300_000);

  it('Shrine Isles: three computer players', () => {
    const ticks = [1, 600, 4000, 12000];
    expect(hashesAt(SHRINE_ISLES_MAP, SKIRMISH_SETTLEMENT, setupOf(AI, 5), ticks)).toEqual({
      1: '22ed6522252cc',
      600: '45abc200f45a8',
      4000: '65ef5dabd36e',
      12000: '5695dba85d40',
    });
  }, 300_000);
});
