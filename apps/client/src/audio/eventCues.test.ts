import type { SimEvent } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { cueForEvent } from './eventCues';

const where = { x: 3, z: 4 };
const hit = (source: 'blade' | 'arrow' | 'burn', material: 'armor' | 'bone'): SimEvent => ({
  kind: 'hit',
  ...where,
  targetId: 1,
  target: 'unit',
  targetOwner: 'me',
  attackerOwner: 'them',
  source,
  material,
});
const built = (ownerId: string): SimEvent => ({
  kind: 'built',
  ...where,
  buildingId: 1,
  buildingType: 'house',
  ownerId,
});

describe('cueForEvent', () => {
  it('gives each weapon one sound, whatever it strikes, where it lands', () => {
    expect(cueForEvent(hit('blade', 'armor'), 'me')).toEqual({ sound: 'bladeHit', at: where });
    expect(cueForEvent(hit('blade', 'bone'), 'me')?.sound).toBe('bladeHit');
    expect(cueForEvent(hit('arrow', 'bone'), 'me')?.sound).toBe('arrowHit');
    expect(cueForEvent(hit('burn', 'armor'), 'me')).toBeNull();
  });

  it('announces only one’s own news, without a place', () => {
    expect(cueForEvent(built('me'), 'me')).toEqual({ sound: 'buildingComplete', at: null });
    expect(cueForEvent(built('them'), 'me')).toBeNull();
  });

  it('gives the Orcs’ Warcamp and boar buildings their own finished sounds', () => {
    const done = (buildingType: string) => ({ ...built('me'), buildingType }) as SimEvent;
    expect(cueForEvent(done('orcWarcamp'), 'me')?.sound).toBe('builtWarcamp');
    expect(cueForEvent(done('orcBurrow'), 'me')?.sound).toBe('builtBurrow');
    expect(cueForEvent(done('orcBoarPen'), 'me')?.sound).toBe('builtBoarPen');
    expect(cueForEvent(done('orcHall'), 'me')?.sound).toBe('buildingComplete');
  });

  it('leaves one’s own new site to the click that placed it', () => {
    const site: SimEvent = { ...built('me'), kind: 'siteStarted' } as SimEvent;
    expect(cueForEvent(site, 'me')).toBeNull();
    expect(cueForEvent(site, 'them')?.sound).toBe('siteStarted');
  });

  it('sounds the Orcs’ spells, the axe throw, and the dragon', () => {
    const cast = (ability: 'warCry' | 'hex'): SimEvent =>
      ({ kind: 'cast', ...where, casterId: 1, ability, ownerId: 'me' }) as SimEvent;
    expect(cueForEvent(cast('warCry'), 'me')?.sound).toBe('castWarCry');
    expect(cueForEvent(cast('hex'), 'me')?.sound).toBe('castHex');
    const axe = {
      kind: 'shot',
      ...where,
      attackerId: 1,
      attackerOwner: 'me',
      weapon: 'axe',
    } as SimEvent;
    expect(cueForEvent(axe, 'me')?.sound).toBe('axeThrow');
    const wakes = { kind: 'dragonWakes', ...where, target: null } as SimEvent;
    expect(cueForEvent(wakes, 'me')).toEqual({ sound: 'dragonRoar', at: where });
    expect(cueForEvent({ kind: 'dragonSlain', by: null }, 'me')).toEqual({
      sound: 'dragonDeath',
      at: null,
    });
  });

  it('gives the Orcs their own cries by unit, and the Wyvern its own and the dragon none', () => {
    const died = (unitType: string): SimEvent =>
      ({
        kind: 'death',
        ...where,
        unitId: 1,
        unitType,
        ownerId: 'me',
        killerOwner: null,
        material: 'flesh',
      }) as SimEvent;
    expect(cueForEvent(died('grunt'), 'me')?.sound).toBe('deathOrc');
    expect(cueForEvent(died('brute'), 'me')?.sound).toBe('deathOrcBig');
    expect(cueForEvent(died('swordsman'), 'me')?.sound).toBe('deathHuman');
    expect(cueForEvent(died('wyvern'), 'me')?.sound).toBe('deathWyvern');
    expect(cueForEvent(died('dragon'), 'me')).toBeNull();
  });

  it('gives skeletons and people different deaths', () => {
    const death = (material: 'flesh' | 'bone'): SimEvent => ({
      kind: 'death',
      ...where,
      unitId: 1,
      unitType: 'serf',
      ownerId: 'me',
      killerOwner: null,
      material,
    });
    expect(cueForEvent(death('flesh'), 'me')?.sound).toBe('deathHuman');
    expect(cueForEvent(death('bone'), 'me')?.sound).toBe('deathSkeleton');
  });
});
