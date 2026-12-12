import type { BUILDINGS } from '@roe/game-data';
import {
  FACTIONS,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  translateBuildingBetween,
  translateUnitBetween,
  type FactionDefinition,
} from '@roe/game-data';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { applyCommand } from '../commands/applyCommand.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, matchSetupIssue, type MatchSetup } from '../match/setup.js';
import { createWorld } from '../world/createWorld.js';
import { factionOf } from './seats.js';

/**
 * No second faction exists yet (Phase C.8), so the plumbing is tested with a stand-in
 * registered for the length of this file: the Humans' record with a few roles given to
 * other catalog entries (houses are storehouses, the serf is a worker, the first hero is
 * the Pathfinder) and a roster that leaves out the Barracks, the Archery Range, the
 * Library, the Swordsman and every technology.
 */
const human = FACTIONS.human as FactionDefinition;
const STANDIN = {
  ...human,
  id: 'standin',
  name: 'Stand-in',
  buildings: human.buildings.filter((b) => !['barracks', 'archeryRange', 'library'].includes(b)),
  units: human.units.filter((u) => u !== 'swordsman'),
  technologies: [],
  buildingRoles: { ...human.buildingRoles, housing: 'storehouse' },
  unitRoles: { ...human.unitRoles, serf: 'worker', heroA: 'pathfinder' },
} as unknown as FactionDefinition;
const registry = FACTIONS as unknown as Record<string, FactionDefinition>;

beforeAll(() => {
  registry.standin = STANDIN;
});
afterAll(() => {
  delete registry.standin;
});

const seats = (second?: string): MatchSetup => ({
  seed: 1,
  seats: [
    { player: 'a', slot: 0, team: 1, color: 'blue', controller: { kind: 'human' } },
    {
      player: 'b',
      slot: 1,
      team: 2,
      color: 'red',
      controller: { kind: 'human' },
      ...(second ? { faction: second as 'human' } : {}),
    },
  ],
});

describe('translating the map data to a faction', () => {
  it('keeps a faction’s own ids and swaps role for role between two', () => {
    expect(translateBuildingBetween('house', human, human)).toBe('house');
    expect(translateBuildingBetween('house', human, STANDIN)).toBe('storehouse');
    expect(translateBuildingBetween('well', human, STANDIN)).toBe('well');
    expect(translateUnitBetween('commander', human, STANDIN)).toBe('pathfinder');
    expect(translateUnitBetween('serf', human, STANDIN)).toBe('worker');
  });

  it('leaves out what the other faction has no role for', () => {
    const none = {
      ...STANDIN,
      id: 'none',
      buildingRoles: { ...STANDIN.buildingRoles, well: null },
    };
    expect(translateBuildingBetween('well', human, none as FactionDefinition)).toBeNull();
    // A building that fills no role of the source faction is not translated.
    expect(translateBuildingBetween('shrine', human, STANDIN)).toBeNull();
  });
});

describe('a seat’s faction', () => {
  it('is checked in the setup, and the Humans are the default', () => {
    expect(matchSetupIssue(SKIRMISH_MAP, seats())).toBeNull();
    expect(matchSetupIssue(SKIRMISH_MAP, seats('human'))).toBeNull();
    expect(matchSetupIssue(SKIRMISH_MAP, seats('elves'))).toMatch(/Unknown faction/);
  });

  it('leaves an all-Human match exactly as it was: no faction in its state', () => {
    const implicit = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, seats()).state;
    const explicit = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, seats('human')).state;
    expect('factions' in implicit).toBe(false);
    expect(explicit).toEqual(implicit);
    expect(factionOf(implicit, 'a')).toBe('human');
  });

  it('gives each seat its faction’s village, serfs and heroes', () => {
    const { world, state } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, seats('standin'));
    expect(state.factions).toEqual({ a: 'human', b: 'standin' });
    expect(factionOf(state, 'b')).toBe('standin');
    const typesOf = (player: string) =>
      state.buildings.filter((b) => b.ownerId === player).map((b) => b.type);
    const houses = SKIRMISH_SETTLEMENT.buildings.filter((p) => p.building === 'house').length;
    expect(typesOf('a').filter((t) => t === 'house')).toHaveLength(houses);
    expect(typesOf('b').filter((t) => t === 'house')).toHaveLength(0);
    expect(typesOf('b').filter((t) => t === 'storehouse').length).toBeGreaterThanOrEqual(houses);
    // The Human slot's world is the one it always had.
    expect(world.buildings.filter((b) => b.slot === 0).length).toBe(
      SKIRMISH_SETTLEMENT.buildings.length,
    );
    const unitsOf = (player: string) =>
      state.units.filter((u) => u.ownerId === player).map((u) => u.type);
    expect(unitsOf('a')).toContain('serf');
    expect(unitsOf('b')).not.toContain('serf');
    expect(unitsOf('b')).toContain('worker');
    expect(unitsOf('a')).toContain('commander');
    expect(unitsOf('b')).toContain('pathfinder');
    expect(unitsOf('b')).not.toContain('commander');
  });

  it('builds a world with the Humans everywhere when no one says otherwise', () => {
    const plain = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, [0, 1]);
    const named = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, [0, 1], () => 'human');
    expect(named.buildings.map((b) => b.definition.id)).toEqual(
      plain.buildings.map((b) => b.definition.id),
    );
  });
});

describe('the roster check on commands', () => {
  function play() {
    const { world, state } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, seats('standin'));
    const rich = {
      ...state,
      stocks: Object.fromEntries(
        Object.keys(state.stocks).map((p) => [
          p,
          {
            ...(state.stocks[p] as object),
            wood: 999,
            stone: 999,
            gold: 999,
            iron: 999,
            food: 999,
          },
        ]),
      ),
    } as typeof state;
    return { ctx: createSimContext(world, rich), state: rich };
  }
  const place = (building: keyof typeof BUILDINGS, x = 0, z = 0) =>
    ({ type: 'placeBuilding', building, x, z, quarterTurns: 0 }) as const;

  it('refuses what is not in the faction’s roster, with its own issue', () => {
    const { ctx, state } = play();
    const refused = applyCommand(ctx, state, 'b', place('barracks'));
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.check.issues).toEqual(['notYourFaction']);
    const hall = state.buildings.find((b) => b.ownerId === 'b' && b.type === 'townHall');
    const research = applyCommand(ctx, state, 'b', {
      type: 'startResearch',
      buildingId: hall?.id ?? 0,
      tech: 'masonry',
    });
    expect(!research.ok && research.check.issues).toEqual(['notYourFaction']);
    const train = applyCommand(ctx, state, 'b', {
      type: 'trainUnit',
      buildingId: hall?.id ?? 0,
      unit: 'swordsman',
    });
    expect(!train.ok && train.check.issues).toEqual(['notYourFaction']);
  });

  it('lets a faction place what it has (other rules still apply), and the Humans everything', () => {
    const { ctx, state } = play();
    const own = applyCommand(ctx, state, 'b', place('lumbermill', 5, 5));
    expect(!own.ok && own.check.issues).not.toContain('notYourFaction');
    const humans = applyCommand(ctx, state, 'a', place('barracks', 5, 5));
    expect(!humans.ok && humans.check.issues).not.toContain('notYourFaction');
  });
});
