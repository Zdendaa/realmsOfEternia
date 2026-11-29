import { COMBAT_RULES } from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId, type PlayerId } from '@roe/shared';
import type { HitSource } from '../events/types.js';
import type { Death } from '../heroes/heroes.js';
import { boostOf, scaled } from '../heroes/status.js';
import { IDLE, isAlive, type UnitInstance } from '../state/units.js';

/**
 * Damage dealt during one tick, summed per target and applied at once afterwards, so
 * the order in which attackers act within the tick doesn't matter.
 */
export class Hits {
  /** Every hit of the tick one by one, in the order dealt (for the tick's events). */
  readonly log: { targetId: EntityId; source: HitSource; owner: PlayerId | null }[] = [];
  private readonly damage = new Map<EntityId, number>();
  /** The owner of the last hit on each target this tick (state order: deterministic). */
  private readonly lastOwner = new Map<EntityId, PlayerId | null>();
  /** The unit or tower that dealt it (null: a fire). */
  private readonly lastBy = new Map<EntityId, EntityId | null>();

  add(
    targetId: EntityId,
    amount: number,
    source: HitSource,
    owner: PlayerId | null = null,
    by: EntityId | null = null,
  ): void {
    this.log.push({ targetId, source, owner });
    this.damage.set(targetId, (this.damage.get(targetId) ?? 0) + amount);
    this.lastOwner.set(targetId, owner);
    this.lastBy.set(targetId, by);
  }

  /** The unit (or tower) behind the last hit on `targetId` this tick. */
  killerIdOf(targetId: EntityId): EntityId | null {
    return this.lastBy.get(targetId) ?? null;
  }

  /** Who dealt the last hit on `targetId` this tick (it gets the credit for a kill). */
  killerOf(targetId: EntityId): PlayerId | null {
    return this.lastOwner.get(targetId) ?? null;
  }

  get size(): number {
    return this.damage.size;
  }

  of(targetId: EntityId): number {
    return this.damage.get(targetId) ?? 0;
  }
}

/**
 * Applies the tick's hits to living units. A unit brought to 0 dies: it drops its task,
 * route, target and cargo and lies on the ground (`diedAt`) until `removeCorpses`.
 * Mutates the working copies. Returns who died this tick and who killed them (the owner
 * of the last hit), for bounties.
 */
export function applyHits(units: UnitInstance[], hits: Hits, tick: number): Death[] {
  const deaths: Death[] = [];
  if (hits.size === 0) return deaths;
  for (const unit of units) {
    const damage = hits.of(unit.id);
    if (damage === 0 || !isAlive(unit)) continue;
    unit.health = Math.max(0, unit.health - scaled(damage, boostOf(unit, 'damageTaken', tick)));
    if (unit.hero) unit.hero = { ...unit.hero, hurtAt: tick };
    if (unit.health > 0) continue;
    unit.diedAt = tick;
    unit.task = IDLE;
    unit.movement = null;
    unit.activity = 'dying';
    unit.carrying = null;
    unit.slowed = null;
    unit.burning = null;
    unit.boosts = null;
    unit.stunned = null;
    if (unit.combat) unit.combat = { ...unit.combat, targetId: null, strikeAt: null, anchor: null };
    deaths.push({
      victim: unit,
      killer: hits.killerOf(unit.id),
      killerId: hits.killerIdOf(unit.id),
    });
  }
  return deaths;
}

const CORPSE_TICKS = Math.round(COMBAT_RULES.corpseSeconds * SIMULATION_TICK_RATE);

/** Units without the corpses that have lain long enough; the same array when none is due. */
export function removeCorpses(units: UnitInstance[], tick: number): UnitInstance[] {
  const due = (u: UnitInstance) => u.diedAt !== null && tick - u.diedAt >= CORPSE_TICKS;
  return units.some(due) ? units.filter((u) => !due(u)) : units;
}
