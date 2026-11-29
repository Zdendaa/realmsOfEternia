import type { CombatRules } from '@roe/game-data';
import type { Vec2 } from '@roe/shared';
import { isFight } from './engagement';

/** A place where the player's units or buildings are fighting. */
export interface FightSite extends Vec2 {
  id: number;
  /** 0–1: fades away over the last moments before the marker goes. */
  strength: number;
}

interface Tracked extends Vec2 {
  id: number;
  hits: { at: number }[];
  lastHitAt: number;
  /** It has been a fight, not just stray hits, so it is marked. */
  marked: boolean;
}

/** How far a site's place moves toward each new hit: it follows the fight, calmly. */
const FOLLOW = 0.15;

const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Groups the player's combat hits into places to mark on the map. Hits near each other
 * are one fight, so a big battle gets one marker, not one per soldier. Pure: the time
 * comes from outside.
 */
export function createFightSites(rules: CombatRules) {
  const { mergeDistance, lingerMs, fadeMs, maxMarkers } = rules.markers;
  let sites: Tracked[] = [];
  let nextId = 1;

  const prune = (now: number) => {
    sites = sites.filter((s) => now - s.lastHitAt < (s.marked ? lingerMs : rules.start.windowMs));
  };

  return {
    note(hits: readonly Vec2[], now: number) {
      if (hits.length === 0) return;
      prune(now);
      for (const hit of hits) {
        let site: Tracked | undefined;
        for (const other of sites) {
          const distance = apart(other, hit);
          if (distance <= mergeDistance && (!site || distance < apart(site, hit))) site = other;
        }
        if (!site) {
          site = { id: nextId++, x: hit.x, z: hit.z, hits: [], lastHitAt: now, marked: false };
          sites.push(site);
        }
        site.x += (hit.x - site.x) * FOLLOW;
        site.z += (hit.z - site.z) * FOLLOW;
        site.lastHitAt = now;
        site.hits = [...site.hits.filter((h) => now - h.at < rules.start.windowMs), { at: now }];
        site.marked ||= isFight(site.hits, now, rules.start);
      }
    },

    /** The fights to mark right now, the latest first. */
    active(now: number): FightSite[] {
      prune(now);
      return sites
        .filter((s) => s.marked)
        .sort((a, b) => b.lastHitAt - a.lastHitAt || a.id - b.id)
        .slice(0, maxMarkers)
        .map(({ id, x, z, lastHitAt }) => ({
          id,
          x,
          z,
          strength: Math.min(1, (lingerMs - (now - lastHitAt)) / fadeMs),
        }));
    },
  };
}
