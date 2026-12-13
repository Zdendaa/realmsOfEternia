import type { AbilityId } from '../heroes/abilities.js';
import type { BuildingId } from '../buildings/definitions.js';
import type { UnitKind } from '../units/definitions.js';
import type { Material, Weapon } from '../units/combat.js';
import type { SoundId } from './sounds.js';

/**
 * Which sound each thing in the world makes. A new unit, weapon or faction adds data
 * here, not code. `null`: nothing of its own (another sound tells it).
 */

/** A shot leaving; melee weapons don't shoot. */
export const SHOT_SOUNDS: Readonly<Record<Weapon, SoundId | null>> = {
  arrow: 'bowShot',
  bolt: 'bowShot',
  axe: 'axeThrow',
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
  axe: 'bladeHit',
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

/**
 * A finished building of one's own that sounds like itself, instead of the generic chime
 * (`buildingComplete`); the Great Hall and the Roost keep the chime.
 */
export const BUILT_SOUNDS: Readonly<Partial<Record<BuildingId, SoundId>>> = {
  orcWarcamp: 'builtWarcamp',
  orcBurrow: 'builtBurrow',
  orcBoarPen: 'builtBoarPen',
};

/**
 * A unit dying, by its kind, where that differs from what it is made of: the Orcs have their
 * own cries, the big ones a lower one. `null`: nothing of its own (the dragon's death is
 * announced by `dragonSlain`; the Wyvern has no recording yet). Other kinds: `DEATH_SOUNDS`.
 */
export const DEATH_BY_UNIT: Readonly<Partial<Record<UnitKind, SoundId | null>>> = {
  peon: 'deathOrc',
  grunt: 'deathOrc',
  axethrower: 'deathOrc',
  shaman: 'deathOrc',
  orcGrunt: 'deathOrc',
  orcThrower: 'deathOrc',
  brute: 'deathOrcBig',
  warchief: 'deathOrcBig',
  orcBrute: 'deathOrcBig',
  wyvern: null,
  dragon: null,
};

/** A building falling, by what it is made of. */
export const COLLAPSE_SOUNDS: Readonly<Partial<Record<Material, SoundId>>> = {
  wood: 'collapseWood',
  stone: 'collapseStone',
};

export const CAST_SOUNDS: Readonly<Partial<Record<AbilityId, SoundId>>> = {
  rally: 'heroCast',
  shockwave: 'heroCast',
  lastStand: 'heroCast',
  fireball: 'spellCast',
  frostNova: 'spellCast',
  massHeal: 'spellCast',
  eagleEye: 'heroCast',
  volley: 'bowShot',
  sapperCharge: 'rockImpact',
  warCry: 'castWarCry',
  stomp: 'castStomp',
  bloodlust: 'castBloodlust',
  lightning: 'castLightning',
  hex: 'castHex',
  spiritHeal: 'castSpiritHeal',
};
