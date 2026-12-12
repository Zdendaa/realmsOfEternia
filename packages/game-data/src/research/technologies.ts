import type { ResourceCost } from '../resources/definitions.js';
import type { ArmorClass } from '../units/combat.js';

/** How the Library panel groups technologies. */
export type TechBranch = 'military' | 'defense' | 'economy';

/** A unit number a technology can change. */
export type UnitStat = 'health' | 'damage' | 'armor' | 'range' | 'cooldown' | 'speed' | 'trainTime';

/** A tower number a technology can change (every tower type of the researcher). */
export type TowerStat = 'towerDamage' | 'towerRange';

/**
 * An economy time a technology can change: felling and chopping a tree (serfs and
 * woodcutters), and a sown field growing ripe.
 */
export type EconomyStat = 'chopTime' | 'growTime';

/**
 * Which units an effect changes: all of them, the kinds named (unit ids, checked by a
 * test: typing them would make units and technologies depend on each other), or an
 * armor class.
 */
export type UnitTarget = 'all' | { kinds: readonly string[] } | { armorClass: ArmorClass };

/** How an effect changes a number: `add` first, then `mul` (a factor). */
interface Change {
  op: 'add' | 'mul';
  amount: number;
}

export type StatEffect = Change &
  (
    | { stat: UnitStat; target: UnitTarget }
    /** `wall`: wall segments and gates; `building`: everything else, towers included. */
    | { stat: 'buildingHealth'; target: 'building' | 'wall' }
    | { stat: TowerStat }
    | { stat: EconomyStat }
  );

export interface TechnologyDefinition {
  id: string;
  name: string;
  description: string;
  branch: TechBranch;
  /** Its picture: an `IconId` (typed as text for the same reason as `kinds` above; a test checks it). */
  icon: string;
  /** Paid from the stock when it is queued at a Library. */
  cost: ResourceCost;
  /** Seconds of research once it is first in its Library's queue. */
  researchTime: number;
  /** Technologies that must be researched first (all of them). */
  requires?: readonly string[];
  /** Numbers it improves for its researcher. (What it unlocks is not listed here.) */
  effects?: readonly StatEffect[];
  /** The faction whose Library offers it (absent: the Humans). */
  faction?: string;
  /** One of a series of upgrades (the Library shows a series as one row). */
  series?: { id: string; tier: number };
}

/**
 * The technology tree. What a technology unlocks is written on the unlocked building or
 * unit (its `requires`), never here, so there is one source of truth; `unlocksOf` reads it
 * back. Researched once per player, kept for the rest of the game.
 */
export const TECHNOLOGIES = {
  masonry: {
    id: 'masonry',
    name: 'Masonry',
    description: 'Cut stone for building: stone walls, stone gates and stone towers.',
    branch: 'defense',
    icon: 'buildings/stoneWall',
    cost: { stone: 8, gold: 2 },
    researchTime: 40,
  },
  engineering: {
    id: 'engineering',
    name: 'Engineering',
    description: 'Siege engines: the Siege Workshop and battering rams.',
    branch: 'military',
    icon: 'units/ram',
    cost: { wood: 10, iron: 2, gold: 3 },
    researchTime: 50,
  },
  ballistics: {
    id: 'ballistics',
    name: 'Ballistics',
    description: 'Throwing arms and counterweights: catapults.',
    branch: 'military',
    icon: 'units/catapult',
    cost: { wood: 8, iron: 4, gold: 4 },
    researchTime: 50,
    requires: ['engineering'],
  },
  mechanics: {
    id: 'mechanics',
    name: 'Mechanics',
    description: 'Windlasses and steel bows: the crossbow tower.',
    branch: 'defense',
    icon: 'buildings/crossbowTower',
    cost: { wood: 6, iron: 4, gold: 3 },
    researchTime: 45,
    requires: ['masonry'],
  },
  arcaneStudies: {
    id: 'arcaneStudies',
    name: 'Arcane Studies',
    description: 'Bound magic in stone: the magic tower.',
    branch: 'defense',
    icon: 'buildings/magicTower',
    cost: { stone: 6, gold: 8 },
    researchTime: 45,
    requires: ['masonry'],
  },
  alchemy: {
    id: 'alchemy',
    name: 'Alchemy',
    description: 'Burning oils and powders: the fire tower.',
    branch: 'defense',
    icon: 'buildings/fireTower',
    cost: { wood: 6, iron: 3, gold: 4 },
    researchTime: 45,
    requires: ['masonry'],
  },
  forgedBlades1: {
    id: 'forgedBlades1',
    name: 'Forged Blades I',
    description: 'Swordsmen and spearmen hit harder (+1 damage).',
    branch: 'military',
    icon: 'items/sword',
    cost: { iron: 3, gold: 2 },
    researchTime: 40,
    effects: [
      { stat: 'damage', op: 'add', amount: 1, target: { kinds: ['swordsman', 'spearman'] } },
    ],
    series: { id: 'forgedBlades', tier: 1 },
  },
  forgedBlades2: {
    id: 'forgedBlades2',
    name: 'Forged Blades II',
    description: 'Swordsmen and spearmen hit harder (+1 more damage).',
    branch: 'military',
    icon: 'items/sword',
    cost: { iron: 4, gold: 4 },
    researchTime: 50,
    requires: ['forgedBlades1', 'engineering'],
    effects: [
      { stat: 'damage', op: 'add', amount: 1, target: { kinds: ['swordsman', 'spearman'] } },
    ],
    series: { id: 'forgedBlades', tier: 2 },
  },
  forgedBlades3: {
    id: 'forgedBlades3',
    name: 'Forged Blades III',
    description: 'Swordsmen and spearmen hit harder (+1 more damage).',
    branch: 'military',
    icon: 'items/sword',
    cost: { iron: 6, gold: 6 },
    researchTime: 60,
    requires: ['forgedBlades2'],
    effects: [
      { stat: 'damage', op: 'add', amount: 1, target: { kinds: ['swordsman', 'spearman'] } },
    ],
    series: { id: 'forgedBlades', tier: 3 },
  },
  chainMail1: {
    id: 'chainMail1',
    name: 'Chain Mail I',
    description: 'Infantry, the Commander too, takes less damage (+1 armor).',
    branch: 'military',
    icon: 'items/shield',
    cost: { iron: 4, gold: 2 },
    researchTime: 40,
    effects: [{ stat: 'armor', op: 'add', amount: 1, target: { armorClass: 'infantry' } }],
    series: { id: 'chainMail', tier: 1 },
  },
  chainMail2: {
    id: 'chainMail2',
    name: 'Chain Mail II',
    description: 'Infantry takes less damage (+1 more armor).',
    branch: 'military',
    icon: 'items/shield',
    cost: { iron: 5, gold: 4 },
    researchTime: 50,
    requires: ['chainMail1', 'engineering'],
    effects: [{ stat: 'armor', op: 'add', amount: 1, target: { armorClass: 'infantry' } }],
    series: { id: 'chainMail', tier: 2 },
  },
  chainMail3: {
    id: 'chainMail3',
    name: 'Chain Mail III',
    description: 'Infantry takes less damage (+1 more armor).',
    branch: 'military',
    icon: 'items/shield',
    cost: { iron: 6, gold: 6 },
    researchTime: 60,
    requires: ['chainMail2'],
    effects: [{ stat: 'armor', op: 'add', amount: 1, target: { armorClass: 'infantry' } }],
    series: { id: 'chainMail', tier: 3 },
  },
  fletching1: {
    id: 'fletching1',
    name: 'Fletching I',
    description: 'Better arrows: archers hit harder (+1 damage).',
    branch: 'military',
    icon: 'items/bow',
    cost: { wood: 8, gold: 2 },
    researchTime: 40,
    effects: [{ stat: 'damage', op: 'add', amount: 1, target: { kinds: ['archer'] } }],
    series: { id: 'fletching', tier: 1 },
  },
  fletching2: {
    id: 'fletching2',
    name: 'Fletching II',
    description: 'Archers hit harder and shoot farther (+1 damage, +1 range).',
    branch: 'military',
    icon: 'items/bow',
    cost: { wood: 10, gold: 5 },
    researchTime: 50,
    requires: ['fletching1', 'engineering'],
    effects: [
      { stat: 'damage', op: 'add', amount: 1, target: { kinds: ['archer'] } },
      { stat: 'range', op: 'add', amount: 1, target: { kinds: ['archer'] } },
    ],
    series: { id: 'fletching', tier: 2 },
  },
  drill: {
    id: 'drill',
    name: 'Drill',
    description: 'Training soldiers and siege engines takes 15% less time.',
    branch: 'military',
    icon: 'buildings/barracks',
    cost: { food: 10, gold: 4 },
    researchTime: 45,
    effects: [{ stat: 'trainTime', op: 'mul', amount: 0.85, target: 'all' }],
  },
  reinforcedMasonry1: {
    id: 'reinforcedMasonry1',
    name: 'Reinforced Masonry I',
    description: 'Buildings get 10% more health, walls and gates 15%.',
    branch: 'defense',
    icon: 'buildings/stoneTower',
    cost: { wood: 4, stone: 10 },
    researchTime: 40,
    effects: [
      { stat: 'buildingHealth', op: 'mul', amount: 1.1, target: 'building' },
      { stat: 'buildingHealth', op: 'mul', amount: 1.15, target: 'wall' },
    ],
    series: { id: 'reinforcedMasonry', tier: 1 },
  },
  reinforcedMasonry2: {
    id: 'reinforcedMasonry2',
    name: 'Reinforced Masonry II',
    description: 'Buildings get 10% more health again, walls and gates 15%.',
    branch: 'defense',
    icon: 'buildings/stoneTower',
    cost: { stone: 14, iron: 3 },
    researchTime: 50,
    requires: ['reinforcedMasonry1', 'masonry'],
    effects: [
      { stat: 'buildingHealth', op: 'mul', amount: 1.1, target: 'building' },
      { stat: 'buildingHealth', op: 'mul', amount: 1.15, target: 'wall' },
    ],
    series: { id: 'reinforcedMasonry', tier: 2 },
  },
  towerGarrison1: {
    id: 'towerGarrison1',
    name: 'Tower Garrison I',
    description: 'Towers do 10% more damage.',
    branch: 'defense',
    icon: 'buildings/woodenTower',
    cost: { wood: 6, gold: 3 },
    researchTime: 40,
    effects: [{ stat: 'towerDamage', op: 'mul', amount: 1.1 }],
    series: { id: 'towerGarrison', tier: 1 },
  },
  towerGarrison2: {
    id: 'towerGarrison2',
    name: 'Tower Garrison II',
    description: 'Towers do 10% more damage again.',
    branch: 'defense',
    icon: 'buildings/woodenTower',
    cost: { iron: 3, gold: 6 },
    researchTime: 50,
    requires: ['towerGarrison1', 'masonry'],
    effects: [{ stat: 'towerDamage', op: 'mul', amount: 1.1 }],
    series: { id: 'towerGarrison', tier: 2 },
  },
  sharpAxes: {
    id: 'sharpAxes',
    name: 'Sharp Axes',
    description: 'Serfs and woodcutters fell trees in half the time.',
    branch: 'economy',
    icon: 'items/axe',
    cost: { wood: 4, iron: 1 },
    researchTime: 30,
    effects: [{ stat: 'chopTime', op: 'mul', amount: 0.5 }],
  },
  cropRotation: {
    id: 'cropRotation',
    name: 'Crop Rotation',
    description: 'Sown fields ripen in 30% less time.',
    branch: 'economy',
    icon: 'buildings/field',
    cost: { wood: 6, food: 6 },
    researchTime: 35,
    effects: [{ stat: 'growTime', op: 'mul', amount: 0.7 }],
  },

  // The Orcs' Library (Phase C.8b): clubs, hides, axes, drums and boars.
  clubs1: {
    id: 'clubs1',
    faction: 'orc',
    name: 'Sharpened Clubs I',
    description: 'Grunts and Brutes hit harder (+2 damage).',
    branch: 'military',
    icon: 'items/axe',
    cost: { wood: 4, iron: 2 },
    researchTime: 35,
    effects: [{ stat: 'damage', op: 'add', amount: 2, target: { kinds: ['grunt', 'brute'] } }],
    series: { id: 'clubs', tier: 1 },
  },
  clubs2: {
    id: 'clubs2',
    faction: 'orc',
    name: 'Sharpened Clubs II',
    description: 'Grunts and Brutes hit harder still (+2 damage).',
    branch: 'military',
    icon: 'items/axe',
    cost: { wood: 6, iron: 4, gold: 2 },
    researchTime: 45,
    requires: ['clubs1'],
    effects: [{ stat: 'damage', op: 'add', amount: 2, target: { kinds: ['grunt', 'brute'] } }],
    series: { id: 'clubs', tier: 2 },
  },
  hides1: {
    id: 'hides1',
    faction: 'orc',
    name: 'Thick Hides I',
    description: 'Grunts, Brutes and Axethrowers take less damage (+1 armor).',
    branch: 'military',
    icon: 'items/shield',
    cost: { wood: 4, food: 4 },
    researchTime: 35,
    effects: [
      { stat: 'armor', op: 'add', amount: 1, target: { kinds: ['grunt', 'brute', 'axethrower'] } },
    ],
    series: { id: 'hides', tier: 1 },
  },
  hides2: {
    id: 'hides2',
    faction: 'orc',
    name: 'Thick Hides II',
    description: 'Hardened hides (+1 armor more).',
    branch: 'military',
    icon: 'items/shield',
    cost: { wood: 6, food: 6, gold: 2 },
    researchTime: 45,
    requires: ['hides1'],
    effects: [
      { stat: 'armor', op: 'add', amount: 1, target: { kinds: ['grunt', 'brute', 'axethrower'] } },
    ],
    series: { id: 'hides', tier: 2 },
  },
  balancedAxes: {
    id: 'balancedAxes',
    faction: 'orc',
    name: 'Balanced Axes',
    description: 'Axethrowers hit harder (+2 damage) and throw farther (+1 range).',
    branch: 'military',
    icon: 'items/bow',
    cost: { wood: 5, iron: 2, gold: 1 },
    researchTime: 40,
    effects: [
      { stat: 'damage', op: 'add', amount: 2, target: { kinds: ['axethrower'] } },
      { stat: 'range', op: 'add', amount: 1, target: { kinds: ['axethrower'] } },
    ],
  },
  warDrums: {
    id: 'warDrums',
    faction: 'orc',
    name: 'War Drums',
    description: 'The horde marches faster (+10% speed).',
    branch: 'military',
    icon: 'items/sword',
    cost: { wood: 5, food: 5, gold: 2 },
    researchTime: 40,
    effects: [
      {
        stat: 'speed',
        op: 'mul',
        amount: 1.1,
        target: { kinds: ['grunt', 'brute', 'axethrower', 'warchief', 'shaman'] },
      },
    ],
  },
  wyvernTaming: {
    id: 'wyvernTaming',
    faction: 'orc',
    name: 'Wyvern Taming',
    description: 'The Wyvern Roost, where the horde trains fast flying raiders.',
    branch: 'military',
    icon: 'units/wyvern',
    cost: { wood: 8, iron: 6, gold: 6 },
    researchTime: 60,
    requires: ['clubs2', 'warDrums'],
  },
  boarBreeding: {
    id: 'boarBreeding',
    faction: 'orc',
    name: 'Boar Breeding',
    description: 'Boar pens fatten their herds in 25% less time.',
    branch: 'economy',
    icon: 'buildings/field',
    cost: { wood: 5, food: 5 },
    researchTime: 30,
    effects: [{ stat: 'growTime', op: 'mul', amount: 0.75 }],
  },
} as const satisfies Record<string, TechnologyDefinition>;

export type TechId = keyof typeof TECHNOLOGIES;

export const TECH_IDS = Object.keys(TECHNOLOGIES) as readonly TechId[];

/** Narrows an arbitrary string (e.g. from a network message) to a known technology id. */
export function isTechId(value: unknown): value is TechId {
  return typeof value === 'string' && Object.hasOwn(TECHNOLOGIES, value);
}

/** The technologies `tech` needs first (directly). */
export const prerequisitesOf = (tech: TechId): readonly TechId[] =>
  ((TECHNOLOGIES[tech] as TechnologyDefinition).requires ?? []) as readonly TechId[];

/** Rules of research at the Library. */
export const RESEARCH_RULES = {
  /** Most technologies queued at once (the one in research included). */
  queueLimit: 3,
} as const;
