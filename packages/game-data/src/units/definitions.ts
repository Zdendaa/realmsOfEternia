import { SIEGE_SIZE } from '../assets/siegeModels.js';
import type { AttackDefinition, CombatStats } from './combat.js';
import type { UnitDefinition } from './types.js';

/** Villagers can be killed but don't fight back. */
const VILLAGER_COMBAT = { health: 40, armor: 0, armorClass: 'villager' } as const;

/** Unit catalog: villagers and the Humans' base army. Numbers are starting values, tuned in play. */
export const UNITS = {
  serf: {
    id: 'serf',
    experience: 3,
    sight: 7,
    name: 'Serf',
    description: 'Builds construction sites. Recruited at the Town Hall.',
    cost: { food: 2 },
    // A brisk walk. The character's walk cycle plays at speed / ~0.62 units/s (~3.2×) to
    // keep the feet planted: quick steps, which read fine at RTS zoom. See CHARACTER_PACK.serf.
    speed: 2,
    radius: 0.4,
    maxPerPlayer: 200,
    controllable: true,
    combat: VILLAGER_COMBAT,
  },
  worker: {
    id: 'worker',
    experience: 3,
    sight: 7,
    name: 'Worker',
    description: 'Works in a production building. Arrives when the building is finished.',
    cost: {},
    speed: 2,
    radius: 0.4,
    // One per production building (and only with free housing); the cap only guards
    // against runaway spawning.
    maxPerPlayer: 200,
    controllable: false,
    combat: VILLAGER_COMBAT,
  },
  swordsman: {
    id: 'swordsman',
    experience: 20,
    sight: 10,
    name: 'Swordsman',
    description: 'Armored infantry with sword and shield. Strong against infantry.',
    cost: { food: 3, iron: 2, gold: 1 },
    trainTime: 20,
    speed: 2.2,
    radius: 0.45,
    maxPerPlayer: 200,
    controllable: true,
    combat: {
      health: 120,
      armor: 3,
      armorClass: 'infantry',
      sightRange: 9,
      attack: {
        kind: 'melee',
        damage: 12,
        cooldown: 1.2,
        windup: 0.5,
        range: 0.6,
        bonus: { infantry: 1.5, siege: 2 },
      },
    },
  },
  spearman: {
    id: 'spearman',
    experience: 18,
    sight: 10,
    name: 'Spearman',
    description: 'Infantry with a long spear. Breaks buildings; later the answer to cavalry.',
    cost: { food: 2, iron: 1, wood: 2 },
    trainTime: 15,
    speed: 2.2,
    radius: 0.45,
    maxPerPlayer: 200,
    controllable: true,
    combat: {
      health: 90,
      armor: 1,
      armorClass: 'infantry',
      sightRange: 9,
      attack: {
        kind: 'melee',
        damage: 9,
        cooldown: 1.4,
        windup: 0.6,
        range: 1.2,
        bonus: { building: 3, cavalry: 2, siege: 2 },
      },
    },
  },
  archer: {
    id: 'archer',
    experience: 18,
    sight: 12,
    name: 'Archer',
    description: 'Shoots arrows from a distance. Weak up close and against armor.',
    cost: { food: 2, wood: 3, gold: 1 },
    trainTime: 18,
    speed: 2.3,
    radius: 0.4,
    maxPerPlayer: 200,
    controllable: true,
    combat: {
      health: 60,
      armor: 0,
      armorClass: 'ranged',
      sightRange: 11,
      attack: {
        kind: 'ranged',
        damage: 8,
        cooldown: 1.6,
        windup: 0.7,
        range: 9,
        projectileSpeed: 18,
        bonus: { building: 0.5 },
      },
    },
  },
  // Siege engines (built at the Siege Workshop). Large and slow; infantry's blows hit them double.
  ram: {
    id: 'ram',
    requires: 'engineering',
    experience: 30,
    sight: 10,
    name: 'Battering Ram',
    description:
      'Breaks walls, gates, towers and buildings. Shrugs off arrows, but it cannot fight units and falls to infantry.',
    cost: { wood: 10, iron: 3 },
    trainTime: 30,
    speed: 1.4,
    radius: SIEGE_SIZE.radius,
    maxPerPlayer: 20,
    controllable: true,
    combat: {
      health: 500,
      // Most of an arrow's or a light tower shot's damage.
      armor: 6,
      armorClass: 'siege',
      sightRange: 10,
      // About three times a spearman's damage to buildings per second.
      attack: {
        kind: 'melee',
        damage: 34,
        cooldown: 2.5,
        windup: 1,
        range: 0.6,
        bonus: { building: 4 },
        siege: true,
        buildingsOnly: true,
      },
    },
  },
  catapult: {
    id: 'catapult',
    requires: 'ballistics',
    experience: 35,
    // It sees farther than it shoots, so it needs no spotter.
    sight: 18,
    name: 'Catapult',
    description:
      'Hurls rocks from beyond the reach of every tower. Moving units dodge them; helpless up close.',
    cost: { wood: 12, iron: 4, gold: 3 },
    trainTime: 40,
    speed: 1.3,
    radius: SIEGE_SIZE.radius,
    maxPerPlayer: 20,
    controllable: true,
    combat: {
      health: 200,
      armor: 2,
      armorClass: 'siege',
      // Center to the target's edge: the range plus its own radius.
      sightRange: 15 + SIEGE_SIZE.radius,
      attack: {
        kind: 'ranged',
        damage: 16,
        cooldown: 6,
        windup: 1.2,
        range: 15,
        minRange: 5,
        projectileSpeed: 9,
        launchHeight: 2 * SIEGE_SIZE.modelScale,
        splash: { radius: 1.5 },
        bonus: { building: 10 },
        siege: true,
      },
    },
  },
  // Heroes: given by the map (`startingHeroes`), never trained. Their numbers here are
  // level 1's; each level adds to health and damage (`HEROES`).
  commander: {
    id: 'commander',
    experience: 60,
    sight: 12,
    name: 'Commander',
    description: 'A hero in plate with a two-handed sword: tough, and leads from the front.',
    cost: {},
    speed: 2.4,
    radius: 0.5,
    maxPerPlayer: 1,
    controllable: true,
    combat: {
      health: 300,
      armor: 4,
      armorClass: 'infantry',
      sightRange: 9,
      attack: {
        kind: 'melee',
        damage: 18,
        cooldown: 1.3,
        windup: 0.55,
        range: 0.8,
        bonus: { infantry: 1.25, siege: 2 },
      },
    },
  },
  archmage: {
    id: 'archmage',
    experience: 60,
    sight: 12,
    name: 'Archmage',
    description: 'A hero with a staff: bolts from a distance and powerful spells. Fragile.',
    cost: {},
    speed: 2.2,
    radius: 0.45,
    maxPerPlayer: 1,
    controllable: true,
    combat: {
      health: 170,
      armor: 1,
      armorClass: 'ranged',
      sightRange: 10,
      attack: {
        kind: 'ranged',
        damage: 14,
        cooldown: 1.8,
        windup: 0.6,
        range: 9,
        projectileSpeed: 14,
        bonus: { building: 0.5 },
        shot: { look: 'orb', color: '#6fb6ff', size: 0.16 },
        launchHeight: 1.6,
      },
    },
  },
  pathfinder: {
    id: 'pathfinder',
    experience: 60,
    sight: 14,
    name: 'Pathfinder',
    description: 'A hero with a crossbow: a far-sighted scout who sets charges.',
    cost: {},
    speed: 2.5,
    radius: 0.45,
    maxPerPlayer: 1,
    controllable: true,
    combat: {
      health: 200,
      armor: 2,
      armorClass: 'ranged',
      sightRange: 11,
      attack: {
        kind: 'ranged',
        damage: 16,
        cooldown: 1.7,
        windup: 0.4,
        range: 10,
        projectileSpeed: 22,
        bonus: { building: 0.5 },
      },
    },
  },
  // Neutral monsters (camps, waves): never trained, never commanded by a player.
  // They see farther than any hero or archer shoots (about 10): a monster hit from
  // outside its sight wouldn't fight back.
  // Their `building` bonus keeps what they do to buildings well below what they do to
  // units: walls and towers are balanced against that.
  skeletonMinion: {
    id: 'skeletonMinion',
    experience: 10,
    sight: 11,
    name: 'Skeleton',
    description: 'A shambling skeleton with a rusty blade. Weak alone, dangerous in numbers.',
    cost: {},
    bounty: { gold: 1 },
    speed: 1.9,
    radius: 0.4,
    maxPerPlayer: 400,
    controllable: false,
    combat: {
      health: 50,
      armor: 0,
      armorClass: 'monster',
      sightRange: 11,
      attack: {
        kind: 'melee',
        damage: 10,
        cooldown: 1.2,
        windup: 0.5,
        range: 0.6,
        bonus: { siege: 2, building: 0.6 },
      },
    },
  },
  skeletonWarrior: {
    id: 'skeletonWarrior',
    experience: 22,
    sight: 11,
    name: 'Skeleton Warrior',
    description: 'A helmeted skeleton with axe and shield.',
    cost: {},
    bounty: { gold: 2 },
    speed: 1.9,
    radius: 0.45,
    maxPerPlayer: 400,
    controllable: false,
    combat: {
      health: 110,
      armor: 2,
      armorClass: 'monster',
      sightRange: 11,
      attack: {
        kind: 'melee',
        damage: 16,
        cooldown: 1.4,
        windup: 0.6,
        range: 0.7,
        bonus: { siege: 2, building: 0.625 },
      },
    },
  },
  skeletonArcher: {
    id: 'skeletonArcher',
    experience: 12,
    sight: 12,
    name: 'Skeleton Crossbowman',
    description: 'A hooded skeleton with a crossbow.',
    cost: {},
    bounty: { gold: 1 },
    speed: 1.9,
    radius: 0.4,
    maxPerPlayer: 400,
    controllable: false,
    combat: {
      health: 50,
      armor: 0,
      armorClass: 'monster',
      sightRange: 12,
      attack: {
        kind: 'ranged',
        damage: 13,
        cooldown: 1.8,
        windup: 0.4,
        range: 8,
        projectileSpeed: 20,
        bonus: { building: 0.27 },
      },
    },
  },
} as const satisfies Record<string, UnitDefinition>;

export type UnitKind = keyof typeof UNITS;

export function isUnitKind(value: unknown): value is UnitKind {
  return typeof value === 'string' && Object.hasOwn(UNITS, value);
}

/** Health, armor and attack of a unit kind (widened from the catalog's literal types). */
export const combatOf = (kind: UnitKind): CombatStats => UNITS[kind].combat;

/** The attack of a unit kind, or undefined for units that don't fight (villagers). */
export const attackOf = (kind: UnitKind): AttackDefinition | undefined => combatOf(kind).attack;
