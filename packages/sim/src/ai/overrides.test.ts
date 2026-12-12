import {
  AI_BEHAVIORS,
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  SKIRMISH_MAP,
  type AiOverrides,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import { matchSetupIssue, type MatchSetup } from '../match/setup.js';
import { army, play, setupOf } from '../test/aiMatch.js';
import { playStyle } from './style.js';

// Whole matches are played headless here.
vi.setConfig({ testTimeout: 120_000 });

const minutes = (m: number) => m * 60 * SIMULATION_TICK_RATE;

/** One idle human and one computer player with `overrides`. */
function setupWith(overrides?: AiOverrides): MatchSetup {
  const setup = setupOf([['hard', 'aggressive']]);
  return {
    ...setup,
    seats: setup.seats.map((seat) =>
      seat.controller.kind === 'ai' && overrides
        ? { ...seat, controller: { ...seat.controller, overrides } }
        : seat,
    ),
  };
}

const issueOf = (overrides: unknown) =>
  matchSetupIssue(SKIRMISH_MAP, setupWith(overrides as AiOverrides));

describe('per-AI overrides', () => {
  it('are refused when they name what doesn’t exist or can’t be changed', () => {
    expect(issueOf({ off: ['attacks'], personality: { attackStrength: 10 } })).toBeNull();
    expect(issueOf({ off: ['dancing'] })).toMatch(/dancing/);
    expect(issueOf({ personality: { courage: 1 } })).toMatch(/courage/);
    expect(issueOf({ difficulty: { thinkSeconds: 0.1 } })).toMatch(/thinkSeconds/);
    expect(issueOf({ personality: { name: 'Other' } })).toMatch(/name/);
    expect(issueOf({ difficulty: { maxSoldiers: -1 } })).toMatch(/maxSoldiers/);
    expect(issueOf({ difficulty: { maxSoldiers: '9' } })).toMatch(/maxSoldiers/);
  });

  it('replace only the values they name, also in the endgame', () => {
    const ai = {
      difficulty: 'easy' as const,
      personality: 'balanced' as const,
      overrides: { difficulty: { maxSites: 0 }, personality: { attackStrength: 10 } },
    };
    for (const tick of [0, minutes(40)]) {
      const { difficulty, personality } = playStyle(ai, tick, 'human');
      expect(difficulty.maxSites).toBe(0);
      expect(difficulty.maxSoldiers).toBe(AI_DIFFICULTIES.easy.maxSoldiers);
      expect(personality.attackStrength).toBe(10);
      expect(personality.serfs).toBe(AI_PERSONALITIES.balanced.serfs);
    }
  });

  it('are part of the computer player’s memory only when given', () => {
    expect(play(setupWith()).state.ai['ai-1']).not.toHaveProperty('overrides');
    const overrides: AiOverrides = { off: ['attacks'] };
    expect(play(setupWith(overrides)).state.ai['ai-1']?.overrides).toEqual(overrides);
  });

  it('can keep it at home: no attack on a player, though it clears camps', () => {
    const match = play(setupWith({ off: ['attacks', 'scouting'] }));
    const kinds = new Set<string>();
    let scouted = false;
    for (let second = 0; second < 22 * 60; second++) {
      match.run(SIMULATION_TICK_RATE);
      const army = match.state.ai['ai-1']?.army;
      if (army?.mission) kinds.add(army.mission.kind);
      scouted ||= !!army?.scout;
    }
    // Left alone, a Hard Aggressive one attacks by minute 16 or so.
    expect([...kinds]).toEqual(['camp']);
    expect(scouted).toBe(false);
    expect(match.state.ai['ai-1']?.army.raids).toBe(0);
    expect(match.refused).toEqual([]);
  });

  it('can limit its army and what it builds', () => {
    const match = play(
      setupWith({
        difficulty: { maxSoldiers: 3 },
        personality: { armyScale: 1, buildOrder: ['lumbermill', 'bakery', 'rangedTraining'] },
      }),
    );
    let most = 0;
    for (let second = 0; second < 12 * 60; second++) {
      match.run(SIMULATION_TICK_RATE);
      const soldiers = army(match.state, 'ai-1').filter((u) => !u.hero);
      most = Math.max(most, soldiers.length);
    }
    expect(most).toBe(3);
    const placed = match.given.flatMap(({ command }) =>
      command.type === 'placeBuilding' ? [command.building] : [],
    );
    expect(placed).toContain('archeryRange');
    expect(
      placed.filter((b) => !['lumbermill', 'bakery', 'archeryRange', 'house'].includes(b)),
    ).toEqual([]);
  });

  it('with everything off, only orders its soldiers about', () => {
    const match = play(setupWith({ off: AI_BEHAVIORS }));
    match.run(minutes(3));
    const types = new Set(match.given.map((g) => g.command.type));
    expect([...types].filter((t) => t !== 'attackMove' && t !== 'moveUnits')).toEqual([]);
  });

  it('go on the same way from a saved state', () => {
    const setup = setupWith({ off: ['walls'], difficulty: { firstAttackSeconds: 400 } });
    const first = play(setup);
    first.run(minutes(4));
    const second = play(setup);
    second.state = JSON.parse(JSON.stringify(first.state)) as typeof first.state;
    first.run(minutes(2));
    second.run(minutes(2));
    expect(JSON.stringify(second.state)).toBe(JSON.stringify(first.state));
  });
});
