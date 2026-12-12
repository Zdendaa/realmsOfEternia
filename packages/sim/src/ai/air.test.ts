import {
  AI_PERSONALITIES,
  RESOURCE_IDS,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  type AiPersonalityId,
  type ResourceAmounts,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import type { GameState } from '../state/gameState.js';
import { isAlive } from '../state/units.js';
import { play, setupOf } from '../test/aiMatch.js';
import { stepGame } from '../tick/stepGame.js';
import { resolvePersonality } from './style.js';

vi.setConfig({ testTimeout: 300_000 });

const seconds = (s: number) => Math.round(s * SIMULATION_TICK_RATE);
const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 900])) as ResourceAmounts;
const IDS = Object.keys(AI_PERSONALITIES) as AiPersonalityId[];

describe('the personalities and the flier', () => {
  it('build the Roost early (aggressive), in the middle (balanced) or late (defensive)', () => {
    const at = (id: AiPersonalityId) => {
      const { buildOrder } = resolvePersonality(AI_PERSONALITIES[id], 'orc', id);
      return buildOrder.indexOf('orcRoost') / buildOrder.length;
    };
    expect(at('aggressive')).toBeGreaterThan(0);
    expect(at('aggressive')).toBeLessThan(at('balanced'));
    expect(at('balanced')).toBeLessThan(at('defensive'));
  });

  it('want one to three fliers: aggressive most, defensive and balanced two', () => {
    expect(AI_PERSONALITIES.aggressive.air).toBe(3);
    expect(AI_PERSONALITIES.balanced.air).toBe(2);
    expect(AI_PERSONALITIES.defensive.air).toBeGreaterThan(0);
  });

  it('leave the Humans exactly as they were: no flier building in their order', () => {
    for (const id of IDS) {
      const { buildOrder } = resolvePersonality(AI_PERSONALITIES[id], 'human', id);
      expect(buildOrder).not.toContain('orcRoost');
    }
  });

  it('have the Orcs research Wyvern Taming', () => {
    for (const id of IDS) {
      expect(resolvePersonality(AI_PERSONALITIES[id], 'orc', id).research).toContain(
        'wyvernTaming',
      );
    }
  });
});

/** An Orc computer player of `personality` against a Human who does nothing. */
function orcMatch(personality: AiPersonalityId): MatchSetup {
  return {
    seed: 4,
    seats: [
      { player: 'a', slot: 0, team: 1, color: 'blue', controller: { kind: 'human' } },
      {
        player: 'b',
        slot: 1,
        team: 2,
        color: 'red',
        faction: 'orc',
        controller: { kind: 'ai', difficulty: 'normal', personality },
      },
    ],
  };
}

describe('an Orc computer player', () => {
  it('builds the Roost by role and trains Wyverns up to its personality’s number', () => {
    const { world, state: first } = createMatch(
      SKIRMISH_MAP,
      SKIRMISH_SETTLEMENT,
      orcMatch('balanced'),
      { research: ['clubs1', 'clubs2', 'warDrums', 'wyvernTaming'] },
    );
    const ctx = createSimContext(world, first);
    let state: GameState = { ...first, stocks: { ...first.stocks, b: { ...RICH } } };
    let refused = 0;
    for (let tick = 0; tick < seconds(14 * 60); tick++) {
      const result = stepGame(ctx, state);
      state = result.state;
      refused += result.ai.filter((g) => !g.result.ok).length;
      // (Rich the whole time, so the stock is never what holds it back.)
      if (tick % 200 === 0) state = { ...state, stocks: { ...state.stocks, b: { ...RICH } } };
    }
    expect(state.buildings.some((b) => b.ownerId === 'b' && b.type === 'orcRoost')).toBe(true);
    const fliers = state.units.filter(
      (u) => u.ownerId === 'b' && u.type === 'wyvern' && isAlive(u),
    );
    expect(fliers.length).toBe(AI_PERSONALITIES.balanced.air);
    expect(refused).toBe(0);
  });
});

describe('a Human computer player that sees air', () => {
  /** What it starts building in the first ten minutes, with or without an enemy flier in sight. */
  function built(seen: boolean, personality: AiPersonalityId) {
    const match = play(setupOf([['normal', personality]]), {
      research: ['engineering', 'ballistics'],
    });
    match.state = { ...match.state, stocks: { ...match.state.stocks, 'ai-1': { ...RICH } } };
    if (seen) {
      // An enemy flier hovering in sight of its Town Hall (out of the flier's own sight).
      const hall = match.hall('ai-1');
      match.add('human', 'wyvern', 1, { x: hall.x - 20, z: hall.z + 4 });
    }
    match.run(seconds(10 * 60));
    const placed = (building: string) =>
      match.given.filter(
        (g) =>
          g.command.type === 'placeBuilding' &&
          g.player === 'ai-1' &&
          g.command.building === building,
      ).length;
    return {
      towers: placed('woodenTower'),
      ranges: placed('archeryRange'),
      refused: match.refused,
    };
  }

  it('makes sure it has two towers and two archery ranges', () => {
    // (The aggressive one builds no towers, the balanced one a single archery range.)
    const calmTowers = built(false, 'aggressive');
    const alarmedTowers = built(true, 'aggressive');
    expect(calmTowers.towers).toBe(0);
    expect(alarmedTowers.towers).toBe(2);
    const calmRanges = built(false, 'balanced');
    const alarmedRanges = built(true, 'balanced');
    expect(alarmedRanges.ranges).toBe(calmRanges.ranges + 1);
    expect(alarmedTowers.refused).toEqual([]);
    expect(alarmedRanges.refused).toEqual([]);
  });

  it('does nothing of the kind on Easy, which does not answer air', () => {
    const easy = (seen: boolean) => {
      const match = play(setupOf([['easy', 'balanced']]));
      match.state = { ...match.state, stocks: { ...match.state.stocks, 'ai-1': { ...RICH } } };
      if (seen) {
        const hall = match.hall('ai-1');
        match.add('human', 'wyvern', 1, { x: hall.x - 20, z: hall.z + 4 });
      }
      match.run(seconds(10 * 60));
      return match.given.filter(
        (g) => g.command.type === 'placeBuilding' && g.command.building === 'woodenTower',
      ).length;
    };
    expect(easy(true)).toBe(easy(false));
  });
});
