import type { AbilityId } from '../heroes/abilities.js';
import type { Material, Weapon } from '../units/combat.js';
import type { SoundId } from './sounds.js';

/**
 * Which sound each thing in the world makes. A new unit, weapon or faction adds data
 * here, not code. `null`: nothing of its own (another sound tells it).
 */

/**
 * A shot leaving; melee weapons don't shoot. A catapult's release is silent (no file
 * sounds like one): its rock is heard landing.
 */
export const SHOT_SOUNDS: Readonly<Record<Weapon, SoundId | null>> = {
  arrow: 'bowShot',
  bolt: 'bowShot',
  rock: null,
  magic: 'magicShot',
  fire: 'fireShot',
  blade: null,
  spear: null,
  ram: null,
};

/** A bursting shot coming down. */
export const IMPACT_SOUNDS: Readonly<Partial<Record<Weapon, SoundId>>> = {
  rock: 'rockImpact',
  fire: 'fireBurst',
};

/**
 * A hit, by what dealt it: one sound per weapon, whatever it strikes. Absent: rocks and
 * fire (their burst is heard once), a magic bolt landing, burning and abilities (the
 * cast is heard).
 */
export const HIT_SOUNDS: Readonly<Partial<Record<Weapon | 'burn' | 'ability', SoundId>>> = {
  blade: 'bladeHit',
  spear: 'spearHit',
  arrow: 'arrowHit',
  bolt: 'arrowHit',
  ram: 'ramHit',
};

type ByMaterial = Readonly<Record<Material, SoundId>>;

/** Something dying, by what it is made of (wood: siege engines). */
export const DEATH_SOUNDS: ByMaterial = {
  flesh: 'deathHuman',
  armor: 'deathHuman',
  bone: 'deathSkeleton',
  wood: 'siegeWreck',
  stone: 'collapseStone',
};

/** A building falling, by what it is made of. */
export const COLLAPSE_SOUNDS: Readonly<Partial<Record<Material, SoundId>>> = {
  wood: 'collapseWood',
  stone: 'collapseStone',
};

export const CAST_SOUNDS: Readonly<Record<AbilityId, SoundId>> = {
  rally: 'heroCast',
  shockwave: 'heroCast',
  lastStand: 'heroCast',
  fireball: 'spellCast',
  frostNova: 'spellCast',
  massHeal: 'spellCast',
  eagleEye: 'heroCast',
  volley: 'bowShot',
  sapperCharge: 'rockImpact',
};
