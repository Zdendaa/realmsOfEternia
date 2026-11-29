import type { UnitKind } from '@roe/game-data';
import type { SimEvent } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import {
  ALERT_RULES,
  alertsFor,
  createAlertMemory,
  housingAlert,
  insideView,
  type AlertScene,
} from './alerts';

const hit = (x: number, over: Partial<Extract<SimEvent, { kind: 'hit' }>> = {}): SimEvent => ({
  kind: 'hit',
  x,
  z: 0,
  targetId: 1,
  target: 'building',
  targetOwner: 'me',
  attackerOwner: 'foe',
  source: 'blade',
  material: 'wood',
  ...over,
});

const scene = (over: Partial<AlertScene> = {}): AlertScene => ({
  player: 'me',
  teams: { me: 1, friend: 1, foe: 2 },
  kindOf: (): UnitKind => 'swordsman',
  onScreen: () => false,
  over: false,
  ...over,
});

describe('attack alerts', () => {
  it('tells the settlement from the army, the settlement first', () => {
    const soldier = hit(0, { target: 'unit' });
    expect(alertsFor([soldier], scene(), 0, createAlertMemory())).toEqual(['alertArmy']);
    expect(alertsFor([soldier, hit(100)], scene(), 0, createAlertMemory())).toEqual([
      'alertSettlement',
    ]);
    // A villager under attack is the settlement's business.
    expect(alertsFor([soldier], scene({ kindOf: () => 'serf' }), 0, createAlertMemory())).toEqual([
      'alertSettlement',
    ]);
  });

  it('only counts enemies hitting one’s own', () => {
    const memory = createAlertMemory();
    const harmless = [
      hit(0, { targetOwner: 'foe', attackerOwner: 'me' }),
      hit(0, { attackerOwner: 'friend' }),
      hit(0, { attackerOwner: null }),
    ];
    expect(alertsFor(harmless, scene(), 0, memory)).toEqual([]);
  });

  it('keeps an area quiet for its cooldown and all attacks apart by the gap', () => {
    const memory = createAlertMemory();
    const at = (x: number, now: number) => alertsFor([hit(x)], scene(), now, memory);
    expect(at(0, 0)).toHaveLength(1);
    // Every further hit of the same fight: nothing.
    expect(at(5, ALERT_RULES.gapMs + 1)).toEqual([]);
    // Another area, but too soon after the last alert; later it may.
    expect(at(200, ALERT_RULES.gapMs - 1)).toEqual([]);
    expect(at(200, ALERT_RULES.gapMs)).toHaveLength(1);
    expect(at(0, ALERT_RULES.areaCooldownMs)).toHaveLength(1);
  });

  it('says nothing of what is on screen, nor right after looking away', () => {
    const memory = createAlertMemory();
    const watching = scene({ onScreen: () => true });
    expect(alertsFor([hit(0)], watching, 0, memory)).toEqual([]);
    expect(alertsFor([hit(0)], scene(), 1000, memory)).toEqual([]);
    expect(alertsFor([hit(0)], scene(), ALERT_RULES.areaCooldownMs + 1, memory)).toHaveLength(1);
  });

  it('stops once the game is decided', () => {
    expect(alertsFor([hit(0)], scene({ over: true }), 0, createAlertMemory())).toEqual([]);
  });
});

describe('news that is always said', () => {
  it('announces waves, one’s fallen hero and one’s own outcome, despite the gap', () => {
    const memory = createAlertMemory();
    alertsFor([hit(0)], scene(), 0, memory);
    const news: SimEvent[] = [
      { kind: 'wave', triggerId: 'w' },
      { kind: 'heroFell', unitId: 2, hero: 'commander', ownerId: 'me', x: 0, z: 0 },
      { kind: 'heroFell', unitId: 3, hero: 'commander', ownerId: 'foe', x: 0, z: 0 },
      { kind: 'decided', ownerId: 'me', result: 'won' },
      { kind: 'decided', ownerId: 'foe', result: 'lost' },
    ];
    expect(alertsFor(news, scene({ over: true }), 10, memory)).toEqual([
      'alertWave',
      'alertHeroFell',
      'stingerVictory',
    ]);
  });
});

describe('housingAlert', () => {
  it('sounds as the housing fills, not at the start or while it stays full', () => {
    const memory = createAlertMemory();
    const full = { used: 10, capacity: 10 };
    const free = { used: 9, capacity: 10 };
    expect(housingAlert(full, 0, memory)).toBeNull();
    expect(housingAlert(free, 1, memory)).toBeNull();
    expect(housingAlert(full, 2, memory)).toBe('alertHousing');
    expect(housingAlert(full, 100_000, memory)).toBeNull();
    // Full again too soon.
    housingAlert(free, 100_001, memory);
    expect(housingAlert(full, 100_002, memory)).toBe('alertHousing');
    housingAlert(free, 100_003, memory);
    expect(housingAlert(full, 100_004, memory)).toBeNull();
  });
});

describe('insideView', () => {
  const view = [
    { x: -10, z: -20 },
    { x: 10, z: -20 },
    { x: 5, z: 5 },
    { x: -5, z: 5 },
  ];

  it('knows the ground on screen, whichever way the corners run', () => {
    expect(insideView(view, { x: 0, z: 0 })).toBe(true);
    expect(insideView([...view].reverse(), { x: 0, z: 0 })).toBe(true);
    expect(insideView(view, { x: 9, z: 0 })).toBe(false);
    expect(insideView(view, { x: 0, z: 30 })).toBe(false);
    expect(insideView([], { x: 0, z: 0 })).toBe(false);
  });
});
