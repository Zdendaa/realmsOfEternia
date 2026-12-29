import { SKIRMISH_MAP, SKIRMISH_SETTLEMENT } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { validateCommand } from '../commands/applyCommand.js';
import { parseCommand, type IssuedCommand } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { stepGame } from '../tick/stepGame.js';

/** A match of people, one for every team listed. */
function match(...teams: number[]) {
  const colors = ['blue', 'red', 'green', 'yellow'] as const;
  const setup: MatchSetup = {
    seed: 1,
    seats: teams.map((team, slot) => ({
      player: `p${slot + 1}`,
      slot,
      team,
      color: colors[slot] ?? 'blue',
      controller: { kind: 'human' },
    })),
  };
  const { world, state: first } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, setup);
  const ctx = createSimContext(world, first, { visions: setup.seats.map((s) => s.player) });
  let state = first;
  const surrender = (...players: string[]) => {
    const commands: IssuedCommand[] = players.map((issuer) => ({
      issuer,
      command: { type: 'surrender' },
    }));
    const step = stepGame(ctx, state, commands);
    state = step.state;
    return step.results;
  };
  const results = () =>
    Object.fromEntries(Object.entries(state.outcome).map(([id, o]) => [id, o.result]));
  return { ctx, surrender, results, state: () => state };
}

describe('surrender', () => {
  it('is a command', () => {
    expect(parseCommand({ type: 'surrender', player: 'p2' })).toEqual({ type: 'surrender' });
  });

  it('gives the other side the win on the same tick', () => {
    const game = match(1, 2);
    game.surrender('p1');
    expect(game.results()).toEqual({ p1: 'lost', p2: 'won' });
    expect(game.state().outcome.p1?.by).toBe('surrender');
    expect(game.state().outcome.p2?.by).toBeUndefined();
  });

  it('leaves a free-for-all running until one side stands', () => {
    const game = match(1, 2, 3);
    game.surrender('p2');
    expect(game.results()).toEqual({ p2: 'lost' });
    game.surrender('p3');
    expect(game.results()).toEqual({ p1: 'won', p2: 'lost', p3: 'lost' });
  });

  it('beats a team only when all its members are out', () => {
    const game = match(1, 1, 2);
    game.surrender('p1');
    expect(game.results()).toEqual({ p1: 'lost' });
    game.surrender('p2');
    expect(game.results()).toEqual({ p1: 'lost', p2: 'lost', p3: 'won' });
  });

  it('takes no more orders from a player who gave up, nor a second surrender', () => {
    const game = match(1, 2, 3);
    game.surrender('p1');
    const [again] = game.surrender('p1');
    expect(again?.ok).toBe(false);
    const check = validateCommand(game.ctx, game.state(), 'p1', { type: 'surrender' });
    expect(check.issues).toEqual(['gameOver']);
    // What stands stays.
    expect(game.state().buildings.some((b) => b.ownerId === 'p1')).toBe(true);
  });
});
