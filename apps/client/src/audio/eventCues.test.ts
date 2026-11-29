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

  it('leaves one’s own new site to the click that placed it', () => {
    const site: SimEvent = { ...built('me'), kind: 'siteStarted' } as SimEvent;
    expect(cueForEvent(site, 'me')).toBeNull();
    expect(cueForEvent(site, 'them')?.sound).toBe('siteStarted');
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
