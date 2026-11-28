import {
  HERO_RULES,
  HEROES,
  isHeroId,
  UNITS,
  type AttackDefinition,
  type HeroId,
  type UnitDefinition,
  type UnitKind,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId, type PlayerId, type Vec2 } from '@roe/shared';
import type { GameState } from '../state/gameState.js';
import { createUnit, isAlive, type HeroState, type UnitInstance } from '../state/units.js';
import { atFullHealth, unitStats } from '../research/stats.js';
import type { ResearchState } from '../research/research.js';
import { areEnemies, type Teams } from '../combat/hostility.js';

/**
 * Heroes: the one way to create them, their levels, and the experience they earn.
 * Nothing here depends on how a hero arrived (today: the map's starting heroes; later
 * perhaps recruiting), only on `spawnHero`.
 */

export type SpawnHeroIssue = 'unknownHero' | 'heroExists';

export type SpawnHeroResult =
  | { ok: true; state: GameState; unitId: EntityId }
  | { ok: false; state: GameState; issue: SpawnHeroIssue };

/** Whether `owner` already has this hero (a fallen one, in its grave, still counts). */
export const hasHero = (
  { units, graves }: Pick<GameState, 'units' | 'graves'>,
  owner: PlayerId,
  hero: HeroId,
) =>
  units.some((u) => u.type === hero && u.ownerId === owner) ||
  graves.some((g) => g.hero === hero && g.ownerId === owner);

/**
 * Creates `hero` for `owner` at `at`. Every hero is created here, so the rule of at most
 * one of each type per player holds whatever creates them.
 */
export function spawnHero(
  state: GameState,
  hero: string,
  owner: PlayerId,
  at: Vec2,
): SpawnHeroResult {
  if (!isHeroId(hero)) return { ok: false, state, issue: 'unknownHero' };
  if (hasHero(state, owner, hero)) return { ok: false, state, issue: 'heroExists' };
  const unitId = state.nextEntityId;
  const unit = atFullHealth(state.research, createUnit(unitId, hero, owner, at));
  return {
    ok: true,
    unitId,
    state: { ...state, units: [...state.units, unit], nextEntityId: unitId + 1 },
  };
}

/** The level reached with `experience` in total. */
export function levelFor(experience: number): number {
  let level = 1;
  while (
    level < HERO_RULES.maxLevel &&
    experience >= (HERO_RULES.levelExperience[level] ?? Infinity)
  ) {
    level++;
  }
  return level;
}

/** Levels gained above the first by a unit: 0 for everyone but heroes. */
const gainedLevels = (unit: { hero: HeroState | null }) => (unit.hero?.level ?? 1) - 1;

const perLevel = (kind: UnitKind) => (isHeroId(kind) ? HEROES[kind] : null);

/**
 * A unit's full health: its kind's (with its owner's research), plus a hero's growth
 * with its level.
 */
export function maxHealthOf(
  research: ResearchState,
  unit: Pick<UnitInstance, 'type' | 'hero' | 'ownerId'>,
): number {
  return (
    unitStats(research, unit.ownerId, unit.type).combat.health +
    gainedLevels(unit) * (perLevel(unit.type)?.healthPerLevel ?? 0)
  );
}

/**
 * A unit's attack with its owner's research, a hero's damage grown with its level;
 * undefined for villagers.
 */
export function unitAttack(
  research: ResearchState,
  unit: Pick<UnitInstance, 'type' | 'hero' | 'ownerId'>,
): AttackDefinition | undefined {
  const { attack } = unitStats(research, unit.ownerId, unit.type).combat;
  const bonus = gainedLevels(unit) * (perLevel(unit.type)?.damagePerLevel ?? 0);
  return attack && bonus > 0 ? { ...attack, damage: attack.damage + bonus } : attack;
}

/** What killing a unit of this kind is worth to a hero. */
export const experienceWorth = (kind: UnitKind) => (UNITS[kind] as UnitDefinition).experience;

/**
 * Adds experience to a hero (mutating the working copy). A new level raises its full
 * health, and its current health by as much; it doesn't otherwise heal.
 */
export function gainExperience(unit: UnitInstance, amount: number): void {
  if (!unit.hero || amount <= 0) return;
  // Only the level's growth differs, so research doesn't matter here.
  const before = maxHealthOf({}, unit);
  const experience = unit.hero.experience + amount;
  unit.hero = { ...unit.hero, experience, level: levelFor(experience) };
  unit.health += maxHealthOf({}, unit) - before;
}

const REGEN_DELAY = HERO_RULES.regenDelaySeconds * SIMULATION_TICK_RATE;

/**
 * Once a second (staggered by id), every living hero that hasn't been hit for a while
 * regains some health. Mutates the working copies.
 */
export function regenerateHeroes(
  units: UnitInstance[],
  tick: number,
  research: ResearchState,
): void {
  for (const unit of units) {
    if (!unit.hero || !isAlive(unit) || (tick + unit.id) % SIMULATION_TICK_RATE !== 0) continue;
    if (unit.hero.hurtAt !== null && tick - unit.hero.hurtAt < REGEN_DELAY) continue;
    const full = maxHealthOf(research, unit);
    if (unit.health >= full) continue;
    const gain = Math.max(1, Math.floor((full * HERO_RULES.regenPercent) / 100));
    unit.health = Math.min(full, unit.health + gain);
  }
}

export interface Death {
  victim: UnitInstance;
  /** Who dealt the last blow: the player, and the unit or tower (null for a fire). */
  killer: PlayerId | null;
  killerId: EntityId | null;
}

/**
 * Hands out the experience for this tick's deaths: each living hero of the killing side
 * gets all of it for a kill of its own, and a share for its side's kills close by.
 * Several heroes each get their own. Mutates the working copies.
 */
export function grantExperience(
  teams: Teams,
  units: UnitInstance[],
  deaths: readonly Death[],
): void {
  if (deaths.length === 0) return;
  const heroes = units.filter((u) => u.hero && isAlive(u));
  if (heroes.length === 0) return;
  const reach = HERO_RULES.shareRadius ** 2;
  for (const { victim, killer, killerId } of deaths) {
    if (!areEnemies(teams, killer, victim.ownerId)) continue;
    const worth = experienceWorth(victim.type);
    for (const hero of heroes) {
      if (hero.ownerId !== killer) continue;
      if (hero.id === killerId) gainExperience(hero, worth);
      else if ((hero.x - victim.x) ** 2 + (hero.z - victim.z) ** 2 <= reach) {
        gainExperience(hero, Math.floor(worth / HERO_RULES.shareDivisor));
      }
    }
  }
}
