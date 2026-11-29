import { COMBAT_PRESENTATION } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { createFightSites } from './fightSites';

const { mergeDistance, lingerMs, fadeMs, maxMarkers } = COMBAT_PRESENTATION.markers;

/** Three hits at one spot over a second: a fight. */
function fightAt(sites: ReturnType<typeof createFightSites>, x: number, z: number, at = 0) {
  for (const later of [0, 500, 1000]) sites.note([{ x, z }], at + later);
}

describe('fight sites', () => {
  it('marks a fight, not stray hits or one burst', () => {
    const sites = createFightSites(COMBAT_PRESENTATION);
    sites.note([{ x: 0, z: 0 }], 0);
    sites.note([{ x: 1, z: 0 }], 900);
    expect(sites.active(900)).toEqual([]);
    sites.note(
      Array.from({ length: 8 }, () => ({ x: 60, z: 0 })),
      1000,
    );
    expect(sites.active(1000)).toEqual([]);
    sites.note([{ x: 0, z: 1 }], 1400);
    expect(sites.active(1400)).toHaveLength(1);
  });

  it('gives one battle one marker, and a separate fight its own', () => {
    const sites = createFightSites(COMBAT_PRESENTATION);
    for (let i = 0; i < 40; i++) {
      sites.note([{ x: (i % 5) * 2, z: (i % 3) * 2 }], i * 100);
    }
    fightAt(sites, 80, 80, 3000);
    const marked = sites.active(4000);
    expect(marked).toHaveLength(2);
    const [far, near] = marked;
    expect(far?.x).toBeCloseTo(80);
    expect(Math.hypot((near?.x ?? 99) - 4, (near?.z ?? 99) - 2)).toBeLessThan(mergeDistance / 2);
  });

  it('follows a fight that moves, keeping the same marker', () => {
    const sites = createFightSites(COMBAT_PRESENTATION);
    fightAt(sites, 0, 0);
    const [first] = sites.active(1000);
    for (let i = 1; i <= 60; i++) sites.note([{ x: i, z: 0 }], 1000 + i * 100);
    const moved = sites.active(7000);
    expect(moved).toHaveLength(1);
    expect(moved[0]?.id).toBe(first?.id);
    expect(moved[0]?.x).toBeGreaterThan(40);
  });

  it('fades out and goes a while after the last hit', () => {
    const sites = createFightSites(COMBAT_PRESENTATION);
    fightAt(sites, 0, 0);
    expect(sites.active(1000 + lingerMs - fadeMs)[0]?.strength).toBe(1);
    expect(sites.active(1000 + lingerMs - fadeMs / 2)[0]?.strength).toBeCloseTo(0.5);
    expect(sites.active(1000 + lingerMs)).toEqual([]);
  });

  it('shows no more than a few markers, the latest fights first', () => {
    const sites = createFightSites(COMBAT_PRESENTATION);
    for (let i = 0; i < maxMarkers + 3; i++) fightAt(sites, i * 40, 0, i * 10);
    const marked = sites.active(1200);
    expect(marked).toHaveLength(maxMarkers);
    expect(marked[0]?.x).toBeCloseTo((maxMarkers + 2) * 40);
  });
});
