import {
  ABILITIES,
  type AbilityDefinition,
  BUILDING_SIGHT,
  BUILDINGS,
  type BuildingDefinition,
  combatOf,
  TECHNOLOGIES,
  UNITS,
  type TechnologyDefinition,
  type UnitKind,
} from '@roe/game-data';
import { dmath, startSlotsOf, type Vec2 } from '@roe/shared';
import {
  cellCenter,
  createNavGrid,
  isWalkable,
  isWaterCell,
  nearestWalkableCell,
  type NavGrid,
} from '../nav/navGrid.js';
import { findRegions } from '../nav/regions.js';
import { findLandZones, HUB_ZONE, zoneHubOf, type LandZones } from '../nav/zones.js';
import type { SimWorld } from './createWorld.js';

/** A zone this big (cells) is land to live on; smaller ones are scraps (islets, ledges). */
const BIG_ZONE = 2000;
/** Steps along and across a neck when measuring its width, in world units. */
const NECK_STEP = 1;
const ACROSS_STEP = 0.5;

/** The most a range improves by research: everything that adds to it, everything that multiplies. */
function researchedRange(stat: 'range' | 'towerRange', base: number): number {
  let add = 0;
  let mul = 1;
  for (const tech of Object.values(TECHNOLOGIES) as TechnologyDefinition[]) {
    for (const effect of tech.effects ?? []) {
      if (effect.stat !== stat) continue;
      if (effect.op === 'add') add += effect.amount;
      else mul *= effect.amount;
    }
  }
  return (base + add) * Math.max(1, mul);
}

/**
 * How far anything reaches from where it stands, by the game data: unit and tower attack
 * ranges (with every range research), the sight of units and buildings, and hero abilities
 * with their area (except those that only reveal: scouting across water is meant to be).
 * Water a map uses to keep starts apart must be wider than this.
 */
export function maxCrossReach(): number {
  let reach = 0;
  for (const kind of Object.keys(UNITS) as UnitKind[]) {
    const combat = combatOf(kind);
    reach = Math.max(
      reach,
      combat.sightRange ?? 0,
      researchedRange('range', combat.attack?.range ?? 0),
    );
  }
  for (const building of Object.values(BUILDINGS) as BuildingDefinition[]) {
    reach = Math.max(
      reach,
      building.sight ?? BUILDING_SIGHT.default,
      researchedRange('towerRange', building.tower?.attack.range ?? 0),
    );
  }
  for (const ability of Object.values(ABILITIES) as AbilityDefinition[]) {
    if (ability.effects.every((e) => e.kind === 'reveal')) continue;
    reach = Math.max(reach, ability.range + ability.radius);
  }
  return reach;
}

/** What `checkLandRoutes` found. */
export interface LandRouteReport {
  /** Everything that's wrong, in words; empty: the map is good. */
  issues: string[];
  zones: LandZones;
  /** The zone of each start slot (the map's, occupied or not). */
  homes: number[];
  /** The narrowest walkable width of each start's neck (by slot), in world units. */
  neckWidths: number[];
  /** The shortest distance between the land of two different homes, in world units. */
  minWaterGap: number;
}

export interface LandRouteRules {
  /** The narrowest a neck may be. */
  minNeck: number;
  /** The least distance between the land of two homes. */
  minWaterGap: number;
}

/**
 * Checks that a sea map keeps its starts apart and joins them only through the hub, on
 * the ground with its trees and rocks (no buildings):
 * 1. every start can walk to every other;
 * 2. without the hub, the land falls into one big zone per start, each with its start;
 * 3. every neck is at least `minNeck` wide all the way across the moat;
 * 4. the land of two homes is never closer than `minWaterGap`.
 */
export function checkLandRoutes(world: SimWorld, rules: LandRouteRules): LandRouteReport {
  const issues: string[] = [];
  const { sea } = world.water;
  const nav = createNavGrid(world);
  const hub = zoneHubOf(world);
  const zones = findLandZones(nav, hub);
  const slots = startSlotsOf(world.map);
  const starts = slots.map((s) => nearestWalkableCell(nav, s.x, s.z));
  if (!sea) issues.push('the map has no sea');

  const regions = findRegions(nav, null);
  starts.forEach((cell, i) => {
    if (cell < 0) issues.push(`start ${i} has no walkable ground`);
    else if (regions.of[cell] !== regions.of[starts[0] as number]) {
      issues.push(`start ${i} can't walk to start 0`);
    }
  });

  const homes = starts.map((cell) => (cell < 0 ? HUB_ZONE : (zones.of[cell] as number)));
  homes.forEach((zone, i) => {
    if (zone <= HUB_ZONE) issues.push(`start ${i} is not in a home zone`);
    else if (homes.indexOf(zone) !== i)
      issues.push(`starts ${homes.indexOf(zone)} and ${i} share land`);
  });
  const big = zones.sizes.flatMap((size, zone) =>
    zone > HUB_ZONE && size >= BIG_ZONE ? [zone] : [],
  );
  for (const zone of big) {
    if (!homes.includes(zone)) issues.push(`a big piece of land (zone ${zone}) holds no start`);
  }

  const neckWidths = slots.map((slot) =>
    sea ? neckWidth(nav, slot, sea.hubRadius, sea.moatOuter, sea.neckHalfWidth) : 0,
  );
  neckWidths.forEach((width, i) => {
    if (width < rules.minNeck) issues.push(`neck ${i} is only ${width} wide`);
  });

  const minWaterGap = waterGap(nav, zones, homes);
  if (minWaterGap < rules.minWaterGap) {
    issues.push(`two homes are only ${minWaterGap.toFixed(1)} apart across the water`);
  }
  return { issues, zones, homes, neckWidths, minWaterGap };
}

/**
 * The narrowest walkable width of the neck from the hub toward `slot`: cross-sections every
 * unit across the moat, each the longest walkable run through it.
 */
function neckWidth(
  nav: NavGrid,
  slot: Vec2,
  hubRadius: number,
  moatOuter: number,
  half: number,
): number {
  const length = dmath.hypot(slot.x, slot.z);
  const along = { x: slot.x / length, z: slot.z / length };
  const across = { x: -along.z, z: along.x };
  const reach = half + 10;
  let narrowest = Infinity;
  for (let s = hubRadius + 1; s <= moatOuter - 1; s += NECK_STEP) {
    let run = 0;
    let longest = 0;
    for (let t = -reach; t <= reach; t += ACROSS_STEP) {
      const x = along.x * s + across.x * t;
      const z = along.z * s + across.z * t;
      run = isWalkable(nav, x, z) ? run + ACROSS_STEP : 0;
      longest = Math.max(longest, run);
    }
    narrowest = Math.min(narrowest, longest);
  }
  return narrowest;
}

/** The shortest distance between shore cells of two different homes (center to center). */
function waterGap(nav: NavGrid, zones: LandZones, homes: readonly number[]): number {
  const { cols } = nav;
  const shores: { zone: number; at: Vec2 }[] = [];
  for (let i = 0; i < zones.of.length; i++) {
    const zone = zones.of[i] as number;
    if (!homes.includes(zone)) continue;
    const col = i % cols;
    const nextToWater =
      (col > 0 && isWaterCell(nav, i - 1)) ||
      (col < cols - 1 && isWaterCell(nav, i + 1)) ||
      isWaterCell(nav, i - cols) ||
      (i + cols < zones.of.length && isWaterCell(nav, i + cols));
    if (nextToWater) shores.push({ zone, at: cellCenter(nav, i) });
  }
  let gap = Infinity;
  for (let a = 0; a < shores.length; a++) {
    const p = shores[a] as (typeof shores)[number];
    for (let b = a + 1; b < shores.length; b++) {
      const q = shores[b] as (typeof shores)[number];
      if (p.zone === q.zone) continue;
      gap = Math.min(gap, dmath.hypot(p.at.x - q.at.x, p.at.z - q.at.z));
    }
  }
  return gap;
}
