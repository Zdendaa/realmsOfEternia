import type { AbilityId } from '../heroes/abilities.js';
import type { Material, Weapon } from '../units/combat.js';
import type { SoundId } from './sounds.js';

/**
 * Which sound each thing in the world makes. A new unit, weapon or faction adds data
 * here, not code. `null`: nothing of its own (another sound tells it).
 */

/** A shot leaving; melee weapons don't shoot. */
export const SHOT_SOUNDS: Readonly<Record<Weapon, SoundId | null>> = {
  arrow: 'bowShot',
  bolt: 'crossbowShot',
  rock: 'catapultShot',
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

type ByMaterial = Readonly<Record<Material, SoundId>>;

const BLADE: ByMaterial = {
  flesh: 'bladeOnFlesh',
  armor: 'bladeOnArmor',
  bone: 'blowOnBone',
  wood: 'blowOnWood',
  stone: 'blowOnStone',
};

const ARROW: ByMaterial = {
  flesh: 'arrowOnFlesh',
  armor: 'arrowOnArmor',
  bone: 'blowOnBone',
  wood: 'arrowOnWood',
  stone: 'arrowOnStone',
};

const RAM: ByMaterial = {
  flesh: 'ramHit',
  armor: 'ramHit',
  bone: 'ramHit',
  wood: 'ramHit',
  stone: 'ramHit',
};

/**
 * A hit, by what dealt it and what it struck. Absent: rocks and fire (their burst is
 * heard once), a magic bolt landing, burning and abilities (the cast is heard).
 */
export const HIT_SOUNDS: Readonly<Partial<Record<Weapon | 'burn' | 'ability', ByMaterial>>> = {
  blade: BLADE,
  spear: BLADE,
  arrow: ARROW,
  bolt: ARROW,
  ram: RAM,
};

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
