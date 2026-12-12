import {
  BUILDINGS,
  FACTIONS,
  HERO_IDS,
  HEROES,
  ABILITIES,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  UNITS,
  type FactionDefinition,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { stepGame } from '../tick/stepGame.js';

const orc = FACTIONS.orc as FactionDefinition;
const human = FACTIONS.human as FactionDefinition;

describe('the Orcs as data', () => {
  it('have heroes with three abilities of their own that exist', () => {
    for (const id of ['warchief', 'shaman'] as const) {
      expect(HERO_IDS).toContain(id);
      const abilities = HEROES[id].abilities;
      expect(abilities).toHaveLength(3);
      for (const ability of abilities) expect(ABILITIES).toHaveProperty(ability);
      // None is the Humans'.
      for (const ability of abilities) {
        const humans = [
          ...HEROES.commander.abilities,
          ...HEROES.archmage.abilities,
          ...HEROES.pathfinder.abilities,
        ];
        expect(humans).not.toContain(ability);
      }
    }
  });

  it('start faster and poorer than the Humans', () => {
    // A cheaper first army: no iron or gold for a Grunt, and trained sooner than a Swordsman.
    expect(UNITS.grunt.cost).not.toHaveProperty('iron');
    expect(UNITS.grunt.cost).not.toHaveProperty('gold');
    expect(UNITS.grunt.trainTime).toBeLessThan(UNITS.swordsman.trainTime);
    expect(UNITS.peon.cost.food).toBeLessThan(UNITS.serf.cost.food);
    // The Brute is the one that needs iron.
    expect(UNITS.brute.cost.iron).toBeGreaterThan(0);
    // One Warcamp trains all three, where the Humans need two buildings.
    expect(BUILDINGS.orcWarcamp.trains).toEqual(['grunt', 'axethrower', 'brute']);
    // Housing: a Burrow is cheaper and smaller than a House.
    expect(BUILDINGS.orcBurrow.housing).toBeLessThan(BUILDINGS.house.housing);
    const total = (cost: object) =>
      (Object.values(cost) as number[]).reduce((sum, n) => sum + n, 0);
    expect(total(BUILDINGS.orcBurrow.cost)).toBeLessThan(total(BUILDINGS.house.cost));
  });

  it('feed on boars, with no mill or bakery, and less than a field with its chain gives', () => {
    expect(orc.buildingRoles.mill).toBeNull();
    expect(orc.buildingRoles.bakery).toBeNull();
    const pen = BUILDINGS.orcBoarPen.production;
    expect(pen).toMatchObject({ kind: 'farm', crop: 'food' });
    // Food per second of one pen against one field: a field's grain becomes two bread each.
    const field = BUILDINGS.field.production;
    if (pen.kind !== 'farm' || field.kind !== 'farm') throw new Error('both are farms');
    const rate = (growSeconds: number, yieldPerCrop: number) => yieldPerCrop / (growSeconds + 4);
    expect(rate(pen.growSeconds, 1)).toBeLessThan(rate(field.growSeconds, 2));
  });

  it('keep their farm buildings walkable, so the keeper can reach every plot', () => {
    for (const id of orc.buildings) {
      const building = BUILDINGS[id] as { production?: { kind: string }; walkable?: boolean };
      if (building.production?.kind === 'farm') expect(building.walkable, id).toBe(true);
    }
  });

  it('fortify with a palisade and wooden towers only', () => {
    expect(orc.buildingRoles.wall2).toBeNull();
    expect(orc.buildingRoles.gate2).toBeNull();
    expect(orc.buildingRoles.tower2).toBeNull();
    expect(orc.buildingRoles.towerMagic).toBeNull();
    expect(orc.buildingRoles.towerFire).toBeNull();
    expect(orc.buildings).not.toContain('stoneWall');
    expect(orc.buildings).not.toContain('magicTower');
  });

  it('have their own research, apart from the Humans', () => {
    const own = orc.technologies.filter((t) => !human.technologies.includes(t));
    expect(own.length).toBeGreaterThanOrEqual(7);
    expect(human.technologies).not.toContain('clubs1');
    expect(orc.technologies).not.toContain('forgedBlades1');
  });
});

describe('an Orc seat in a match', () => {
  const setup = (second: 'human' | 'orc'): MatchSetup => ({
    seed: 3,
    seats: [
      {
        player: 'a',
        slot: 0,
        team: 1,
        color: 'blue',
        faction: 'orc',
        controller: { kind: 'human' },
      },
      {
        player: 'b',
        slot: 1,
        team: 2,
        color: 'red',
        faction: second,
        controller: { kind: 'ai', difficulty: 'normal', personality: 'balanced' },
      },
    ],
  });

  it('starts with the horde’s village, peons and heroes, and the Humans’ stays theirs', () => {
    const { state } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, setup('human'));
    const kinds = (player: string) =>
      new Set(state.buildings.filter((b) => b.ownerId === player).map((b) => b.type));
    expect(kinds('a')).toContain('orcHall');
    expect(kinds('a')).toContain('orcBurrow');
    expect(kinds('a')).toContain('orcBoarPen');
    expect(kinds('a')).not.toContain('townHall');
    expect(kinds('a')).not.toContain('mill');
    expect(kinds('a')).not.toContain('bakery');
    expect(kinds('b')).toContain('townHall');
    const units = (player: string) =>
      new Set(state.units.filter((u) => u.ownerId === player).map((u) => u.type));
    expect(units('a')).toContain('peon');
    expect(units('a')).toContain('warchief');
    expect(units('a')).toContain('shaman');
    expect(units('a')).not.toContain('serf');
    expect(units('b')).toContain('serf');
  });

  it('is played by the computer: an Orc against a Human for twenty minutes builds, trains and never errs', () => {
    const { world, state: first } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, {
      ...setup('human'),
      seats: setup('human').seats.map((seat, i) =>
        i === 0
          ? {
              ...seat,
              controller: {
                kind: 'ai' as const,
                difficulty: 'normal' as const,
                personality: 'balanced' as const,
              },
            }
          : seat,
      ),
    });
    const ctx = createSimContext(world, first);
    let state = first;
    let refused = 0;
    for (let tick = 0; tick < 20 * 60 * SIMULATION_TICK_RATE; tick++) {
      const result = stepGame(ctx, state);
      state = result.state;
      refused += result.ai.filter((g) => !g.result.ok).length;
    }
    const mine = state.buildings.filter((b) => b.ownerId === 'a');
    const types = new Set(mine.map((b) => b.type));
    expect(types).toContain('orcWarcamp');
    const trained = state.units.filter(
      (u) => u.ownerId === 'a' && ['grunt', 'axethrower', 'brute'].includes(u.type),
    );
    expect(trained.length).toBeGreaterThan(0);
    expect(refused).toBe(0);
  }, 300_000);
});
