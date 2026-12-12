import {
  AI_PERSONALITIES,
  AI_UNIT_STRENGTH,
  BUILDING_ROLES,
  BUILDINGS,
  buildingOfRole,
  DEFAULT_FACTION,
  depositOf,
  FACTION_IDS,
  FACTIONS,
  factionOfBuilding,
  factionOfUnit,
  isFactionId,
  isGate,
  isHeroId,
  isWall,
  NEUTRAL_BUILDINGS,
  NEUTRAL_UNITS,
  SHARED_BUILDINGS,
  STORAGE_BUILDINGS,
  SHARED_TECHNOLOGIES,
  SHARED_UNITS,
  TECH_IDS,
  towerOf,
  trainsOf,
  UNIT_ROLES,
  unitOfRole,
  UNITS,
  type BuildingId,
  type AiPersonalityId,
  type FactionDefinition,
  type UnitKind,
} from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { resolvePersonality } from '../ai/style.js';

const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];
const UNIT_KINDS = Object.keys(UNITS) as UnitKind[];
const factions = FACTION_IDS.map((id) => FACTIONS[id] as FactionDefinition);

describe('the factions partition the catalog', () => {
  it('give every building to exactly one faction, or to no one (neutral)', () => {
    for (const building of BUILDING_IDS) {
      const owners = factions.filter((f) => f.buildings.includes(building));
      const neutral = NEUTRAL_BUILDINGS.includes(building);
      // One owner, or none (neutral), or every owner is named as sharing it.
      if (owners.length > 1) expect(SHARED_BUILDINGS, `shared ${building}`).toContain(building);
      else expect(owners.length + (neutral ? 1 : 0), `building ${building}`).toBe(1);
    }
    for (const faction of factions) {
      for (const building of faction.buildings) expect(BUILDINGS).toHaveProperty(building);
    }
  });

  it('give every unit kind to exactly one faction, or to the monsters', () => {
    for (const kind of UNIT_KINDS) {
      const owners = factions.filter((f) => f.units.includes(kind));
      const neutral = NEUTRAL_UNITS.includes(kind);
      if (owners.length > 1) expect(SHARED_UNITS, `shared ${kind}`).toContain(kind);
      else expect(owners.length + (neutral ? 1 : 0), `unit ${kind}`).toBe(1);
    }
    // And the neutral ones really are the monsters: never trained, never commanded.
    for (const kind of NEUTRAL_UNITS) {
      expect(UNITS[kind].controllable).toBe(false);
      expect(UNITS[kind].combat.armorClass).toBe('monster');
    }
  });

  it('give every technology to exactly one faction, or name it as shared', () => {
    for (const tech of TECH_IDS) {
      const owners = factions.filter((f) => f.technologies.includes(tech)).length;
      expect(owners, `tech ${tech}`).toBe(SHARED_TECHNOLOGIES.includes(tech) ? 2 : 1);
    }
  });

  it('look up the owner of a building or unit', () => {
    expect(factionOfBuilding('barracks')).toBe('human');
    expect(factionOfBuilding('shrine')).toBeNull();
    expect(factionOfUnit('swordsman')).toBe('human');
    expect(factionOfUnit('dragon')).toBeNull();
  });

  it('know the default faction, and that is what every older match played', () => {
    expect(DEFAULT_FACTION).toBe('human');
    expect(isFactionId('human')).toBe(true);
    expect(isFactionId('elf')).toBe(false);
    expect(isFactionId(undefined)).toBe(false);
  });
});

describe('every faction’s roles', () => {
  it('name only what it owns, each building and unit once', () => {
    for (const faction of factions) {
      expect(Object.keys(faction.buildingRoles).sort()).toEqual([...BUILDING_ROLES].sort());
      expect(Object.keys(faction.unitRoles).sort()).toEqual([...UNIT_ROLES].sort());
      const buildings = Object.values(faction.buildingRoles).filter((b) => b !== null);
      const units = Object.values(faction.unitRoles).filter((u) => u !== null);
      for (const building of buildings) expect(faction.buildings).toContain(building);
      for (const unit of units) expect(faction.units).toContain(unit);
      // A building may fill more than one role (the Orcs' Warcamp trains everything).
      if (faction.id === 'human') {
        expect(new Set(buildings).size, 'human building roles').toBe(buildings.length);
      }
      expect(new Set(units).size, `${faction.id} unit roles`).toBe(units.length);
    }
  });

  it('mean what they say in the catalog', () => {
    for (const faction of factions) {
      const id = faction.id as (typeof FACTION_IDS)[number];
      const building = (role: (typeof BUILDING_ROLES)[number]) => buildingOfRole(id, role);
      const unit = (role: (typeof UNIT_ROLES)[number]) => unitOfRole(id, role);
      const trains = (role: (typeof BUILDING_ROLES)[number]) => {
        const b = building(role);
        return b === null ? [] : trainsOf(b);
      };
      expect(trains('meleeTraining')).toEqual(
        expect.arrayContaining([unit('frontline'), unit('pike')].filter((u) => u !== null)),
      );
      expect(trains('rangedTraining')).toContain(unit('ranged'));
      expect(trains('rangedTraining')).toContain(unit('ranged'));
      expect(trains('siegeTraining')).toEqual(
        expect.arrayContaining([unit('siegeRam'), unit('siegeRanged')].filter((u) => u !== null)),
      );
      expect(depositOf(building('goldMine') as BuildingId)).toBe('gold');
      expect(depositOf(building('ironMine') as BuildingId)).toBe('iron');
      for (const role of ['wall1', 'wall2'] as const) {
        const b = building(role);
        if (b) expect(isWall(b)).toBe(true);
      }
      for (const role of ['gate1', 'gate2'] as const) {
        const b = building(role);
        if (b) expect(isGate(b)).toBe(true);
      }
      for (const role of ['tower1', 'tower2', 'towerRanged', 'towerMagic', 'towerFire'] as const) {
        const b = building(role);
        if (b) expect(towerOf(b)).toBeDefined();
      }
      for (const role of ['heroA', 'heroB', 'heroC'] as const) {
        const u = unit(role);
        if (u) expect(isHeroId(u)).toBe(true);
      }
      expect(building('hall')).not.toBeNull();
      expect(unit('serf')).not.toBeNull();
    }
  });
});

describe('what a hall must be', () => {
  it('takes goods: every faction’s hall and storage building is a storage building', () => {
    for (const faction of factions) {
      for (const role of ['hall', 'storage'] as const) {
        const id = faction.buildingRoles[role];
        expect(STORAGE_BUILDINGS as readonly (string | null)[], `${faction.id} ${role}`).toContain(
          id,
        );
      }
    }
  });
});

describe('the human record is what the game does today', () => {
  const human = FACTIONS.human;

  it('uses the roles the computer players use by name now', () => {
    expect(human.buildingRoles.hall).toBe('townHall');
    expect(human.unitRoles).toMatchObject({
      serf: 'serf',
      frontline: 'swordsman',
      pike: 'spearman',
      ranged: 'archer',
      siegeRam: 'ram',
      siegeRanged: 'catapult',
    });
  });

  it('covers everything the personalities build, train, research and cast', () => {
    for (const id of Object.keys(AI_PERSONALITIES) as AiPersonalityId[]) {
      const personality = resolvePersonality(AI_PERSONALITIES[id], 'human', id);
      for (const building of personality.buildOrder) expect(human.buildings).toContain(building);
      for (const kind of Object.keys(personality.army)) expect(human.units).toContain(kind);
      for (const kind of Object.keys(personality.siege)) expect(human.units).toContain(kind);
      for (const tech of personality.research) expect(human.technologies).toContain(tech);
      if (personality.towerUpgrade) expect(human.buildings).toContain(personality.towerUpgrade);
      if (personality.wall) expect(human.buildings).toContain(personality.wall.building);
    }
  });

  it('resolves the personalities to exactly the ids the game had before factions', () => {
    const balanced = resolvePersonality(AI_PERSONALITIES.balanced, 'human', 'balanced');
    expect(balanced.army).toEqual({ swordsman: 3, spearman: 3, archer: 4 });
    expect(balanced.siege).toEqual({ ram: 2, catapult: 1 });
    expect(balanced.buildOrder.slice(0, 8)).toEqual([
      'lumbermill',
      'mill',
      'field',
      'field',
      'bakery',
      'field',
      'quarry',
      'archeryRange',
    ]);
    const defensive = resolvePersonality(AI_PERSONALITIES.defensive, 'human', 'defensive');
    expect(defensive.wall?.building).toBe('palisade');
    expect(defensive.towerUpgrade).toBe('crossbowTower');
    expect(defensive.research.slice(0, 3)).toEqual(['masonry', 'mechanics', 'reinforcedMasonry1']);
    expect(
      resolvePersonality(AI_PERSONALITIES.balanced, 'human', 'balanced').towerUpgrade,
    ).toBeNull();
  });

  it('has a strength for every unit a computer player counts', () => {
    for (const kind of human.units) expect(AI_UNIT_STRENGTH).toHaveProperty(kind);
  });
});
