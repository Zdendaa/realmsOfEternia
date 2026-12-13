import { SKIRMISH_MAP, SKIRMISH_SETTLEMENT, STARTING_RESOURCES } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { applyCommand, validateCommand } from '../commands/applyCommand.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';

const ai = { kind: 'ai', difficulty: 'normal', personality: 'balanced' } as const;
const setup: MatchSetup = {
  seed: 1,
  seats: [
    {
      player: 'me',
      slot: 0,
      team: 1,
      color: 'blue',
      faction: 'human',
      controller: { kind: 'human' },
    },
    {
      player: 'orc',
      slot: 1,
      team: 2,
      color: 'red',
      faction: 'orc',
      controller: { kind: 'human' },
    },
    { player: 'bot', slot: 2, team: 3, color: 'green', faction: 'human', controller: ai },
  ],
};

describe('the starting stock', () => {
  const { world, state } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, setup);

  it("gives a person's Human seat ore for a first squad", () => {
    expect(state.stocks.me).toEqual({ ...STARTING_RESOURCES, iron: 8, gold: 10 });
  });

  it('gives a person’s Orc seat meat for the first grunts', () => {
    expect(state.stocks.orc).toEqual({ ...STARTING_RESOURCES, food: 35 });
  });

  it('leaves a computer seat with the plain stock (it opens the ore camps itself)', () => {
    expect(state.stocks.bot).toEqual(STARTING_RESOURCES);
  });

  it('recruits a Peon for what a Peon costs, not what a serf costs', () => {
    const ctx = createSimContext(world, state);
    const hall = state.buildings.find((b) => b.ownerId === 'orc' && b.type === 'orcHall');
    if (!hall) throw new Error('no Great Hall');
    const poor = {
      ...state,
      stocks: { ...state.stocks, orc: { ...STARTING_RESOURCES, food: 1 } },
    };
    const command = { type: 'recruitSerf', buildingId: hall.id } as const;
    expect(validateCommand(ctx, poor, 'orc', command).ok).toBe(true);
    expect(applyCommand(ctx, poor, 'orc', command).ok).toBe(true);
  });
});
