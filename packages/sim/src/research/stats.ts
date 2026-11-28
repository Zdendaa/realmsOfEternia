/**
 * What numbers actually apply to a player's units, towers and buildings: the game data,
 * improved by what the player has researched. Every rule (and every panel) that reads an
 * upgradeable number asks here.
 *
 * Effects apply in the technology table's order, whatever order they were researched in:
 * first everything added, then every factor. Results are cached on the player's list of
 * researched technologies, which is a new array only when something finishes, so combat
 * code pays a lookup, not a calculation. Without research the game data's own objects are
 * returned. Players without research (monsters too) are never changed.
 */
import {
  buildingHealthOf,
  combatOf,
  isWall,
  TECH_IDS,
  TECHNOLOGIES,
  towerOf,
  UNITS,
  type BuildingId,
  type CombatStats,
  type EconomyStat,
  type StatEffect,
  type TechId,
  type TechnologyDefinition,
  type TowerDefinition,
  type UnitDefinition,
  type UnitKind,
  type UnitStat,
  type UnitTarget,
} from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import type { UnitInstance } from '../state/units.js';
import type { ResearchState } from './research.js';

/** A unit kind's numbers for one player. */
export interface UnitStats {
  /** Health (a hero's growth with its level comes on top), armor and attack. */
  readonly combat: CombatStats;
  /** Walking speed in world units per second. */
  readonly speed: number;
  /** Seconds a training building needs for one (0 for units that aren't trained). */
  readonly trainTime: number;
}

/** A building type's numbers for one player. */
export interface BuildingStats {
  /** Hit points when complete. */
  readonly health: number;
  /** How it shoots, if it is a tower. */
  readonly tower: TowerDefinition | undefined;
}

/** Factors on the economy's times (1: unchanged). */
export type EconomyStats = Readonly<Record<EconomyStat, number>>;

interface Table {
  effects: readonly StatEffect[];
  units: Map<UnitKind, UnitStats>;
  buildings: Map<BuildingId, BuildingStats>;
  economy: EconomyStats | null;
}

const newTable = (effects: readonly StatEffect[]): Table => ({
  effects,
  units: new Map(),
  buildings: new Map(),
  economy: null,
});

/** The game data as it is: what everyone without effects gets. */
const BASE = newTable([]);
const tables = new WeakMap<readonly TechId[], Table>();

function tableFor(research: ResearchState, player: PlayerId | null): Table {
  const done = player === null ? undefined : research[player]?.done;
  if (!done || done.length === 0) return BASE;
  let table = tables.get(done);
  if (!table) {
    const effects = TECH_IDS.filter((tech) => done.includes(tech)).flatMap(
      (tech) => (TECHNOLOGIES[tech] as TechnologyDefinition).effects ?? [],
    );
    table = effects.length === 0 ? BASE : newTable(effects);
    tables.set(done, table);
  }
  return table;
}

/** `base` with `effects` (all of one stat) applied: additions first, then factors. */
function modified(base: number, effects: readonly StatEffect[]): number {
  let add = 0;
  let factor = 1;
  for (const effect of effects) {
    if (effect.op === 'add') add += effect.amount;
    else factor *= effect.amount;
  }
  return (base + add) * factor;
}

function targets(target: UnitTarget, kind: UnitKind): boolean {
  if (target === 'all') return true;
  if ('kinds' in target) return target.kinds.includes(kind);
  return combatOf(kind).armorClass === target.armorClass;
}

function computeUnit(effects: readonly StatEffect[], kind: UnitKind): UnitStats {
  const definition: UnitDefinition = UNITS[kind];
  const mine = effects.filter(
    (e) => 'target' in e && e.stat !== 'buildingHealth' && targets(e.target, kind),
  );
  const value = (stat: UnitStat, base: number) =>
    modified(
      base,
      mine.filter((e) => e.stat === stat),
    );
  const base = definition.combat;
  const changed = mine.length > 0;
  return {
    combat: !changed
      ? base
      : {
          ...base,
          health: Math.round(value('health', base.health)),
          armor: value('armor', base.armor),
          ...(base.attack
            ? {
                attack: {
                  ...base.attack,
                  damage: value('damage', base.attack.damage),
                  range: value('range', base.attack.range),
                  cooldown: value('cooldown', base.attack.cooldown),
                },
              }
            : {}),
        },
    speed: value('speed', definition.speed),
    trainTime: value('trainTime', definition.trainTime ?? 0),
  };
}

function computeBuilding(effects: readonly StatEffect[], type: BuildingId): BuildingStats {
  const group = isWall(type) ? 'wall' : 'building';
  const health = effects.filter((e) => e.stat === 'buildingHealth' && e.target === group);
  const tower = towerOf(type);
  const damage = effects.filter((e) => e.stat === 'towerDamage');
  const range = effects.filter((e) => e.stat === 'towerRange');
  return {
    health: Math.round(modified(buildingHealthOf(type), health)),
    tower:
      !tower || (damage.length === 0 && range.length === 0)
        ? tower
        : {
            ...tower,
            attack: {
              ...tower.attack,
              damage: modified(tower.attack.damage, damage),
              range: modified(tower.attack.range, range),
            },
          },
  };
}

/** The numbers of `owner`'s units of `kind`. */
export function unitStats(
  research: ResearchState,
  owner: PlayerId | null,
  kind: UnitKind,
): UnitStats {
  const table = tableFor(research, owner);
  let stats = table.units.get(kind);
  if (!stats) table.units.set(kind, (stats = computeUnit(table.effects, kind)));
  return stats;
}

/** The numbers of `owner`'s buildings of `type`. */
export function buildingStats(
  research: ResearchState,
  owner: PlayerId | null,
  type: BuildingId,
): BuildingStats {
  const table = tableFor(research, owner);
  let stats = table.buildings.get(type);
  if (!stats) table.buildings.set(type, (stats = computeBuilding(table.effects, type)));
  return stats;
}

/** The factors on `owner`'s economy times. */
export function economyStats(research: ResearchState, owner: PlayerId | null): EconomyStats {
  const table = tableFor(research, owner);
  const factor = (stat: EconomyStat) =>
    modified(
      1,
      table.effects.filter((e) => e.stat === stat),
    );
  return (table.economy ??= { chopTime: factor('chopTime'), growTime: factor('growTime') });
}

/** A newly made unit at its owner's full health (mutates and returns it). */
export function atFullHealth(research: ResearchState, unit: UnitInstance): UnitInstance {
  unit.health = unitStats(research, unit.ownerId, unit.type).combat.health;
  return unit;
}

/**
 * When research raises a kind's health, the living units of that player gain the
 * difference, as a hero does with a new level: they aren't otherwise healed. (Buildings
 * need nothing: they store the damage taken, not the health left.) Mutates the working
 * copies.
 */
export function raiseHealth(
  before: ResearchState,
  after: ResearchState,
  players: readonly PlayerId[],
  units: UnitInstance[],
): void {
  if (players.length === 0) return;
  for (const unit of units) {
    const owner = unit.ownerId;
    if (owner === null || !players.includes(owner) || unit.diedAt !== null) continue;
    const gain =
      unitStats(after, owner, unit.type).combat.health -
      unitStats(before, owner, unit.type).combat.health;
    if (gain > 0) unit.health += gain;
  }
}
