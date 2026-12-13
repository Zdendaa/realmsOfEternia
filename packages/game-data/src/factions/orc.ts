import { TECH_IDS, TECHNOLOGIES } from '../research/technologies.js';
import type { FactionDefinition } from './types.js';

/**
 * The Orcs (Phase C.8b): a mass-army people. A Peon is cheaper than a serf, Grunts need no
 * iron or gold, one Warcamp trains the whole horde, food comes from Boar Pens (no mill, no
 * bakery), and they fortify with palisades and wooden towers only. The economy and the
 * siege buildings are shared with the Humans (their own tint and props at draw time); the
 * Great Hall, Burrow, Warcamp and Boar Pen are the Orcs' own.
 */
export const ORC_FACTION = {
  id: 'orc',
  name: 'Orcs',
  // Playable since C.8c (menus, icons, units); the voices wait for sound files.
  playable: true,
  buildings: [
    'orcHall',
    'orcBurrow',
    'orcWarcamp',
    'orcRoost',
    'orcBoarPen',
    'storehouse',
    'lumbermill',
    'quarry',
    'goldMine',
    'ironMine',
    'market',
    'library',
    'siegeWorkshop',
    'palisade',
    'palisadeGate',
    'woodenTower',
  ],
  units: [
    'peon',
    'peonWorker',
    'grunt',
    'axethrower',
    'brute',
    'wyvern',
    'ram',
    'catapult',
    'warchief',
    'shaman',
  ],
  // Their own technologies, and the two that unlock the shared siege engines.
  technologies: [
    ...TECH_IDS.filter((tech) => (TECHNOLOGIES[tech] as { faction?: string }).faction === 'orc'),
    'engineering',
    'ballistics',
  ],
  aiResearch: {
    balanced: [
      'clubs1',
      'hides1',
      'balancedAxes',
      'boarBreeding',
      'clubs2',
      'hides2',
      'warDrums',
      'wyvernTaming',
    ],
    aggressive: [
      'clubs1',
      'warDrums',
      'clubs2',
      'wyvernTaming',
      'hides1',
      'balancedAxes',
      'hides2',
    ],
    defensive: [
      'hides1',
      'boarBreeding',
      'hides2',
      'clubs1',
      'balancedAxes',
      'clubs2',
      'warDrums',
      'wyvernTaming',
    ],
  },
  // Two Boar Pens feed a growing horde slowly: a stock of meat for the first grunts while the player adds pens.
  startingBonus: { food: 15 },
  buildingRoles: {
    hall: 'orcHall',
    housing: 'orcBurrow',
    storage: 'storehouse',
    well: null,
    field: 'orcBoarPen',
    mill: null,
    bakery: null,
    lumbermill: 'lumbermill',
    quarry: 'quarry',
    goldMine: 'goldMine',
    ironMine: 'ironMine',
    market: 'market',
    // One Warcamp trains the whole horde.
    meleeTraining: 'orcWarcamp',
    rangedTraining: 'orcWarcamp',
    siegeTraining: 'siegeWorkshop',
    airTraining: 'orcRoost',
    library: 'library',
    wall1: 'palisade',
    wall2: null,
    gate1: 'palisadeGate',
    gate2: null,
    tower1: 'woodenTower',
    tower2: null,
    towerRanged: null,
    towerMagic: null,
    towerFire: null,
  },
  unitRoles: {
    serf: 'peon',
    worker: 'peonWorker',
    frontline: 'grunt',
    pike: 'brute',
    ranged: 'axethrower',
    siegeRam: 'ram',
    siegeRanged: 'catapult',
    air: 'wyvern',
    heroA: 'warchief',
    heroB: 'shaman',
    heroC: null,
  },
} as const satisfies FactionDefinition;
