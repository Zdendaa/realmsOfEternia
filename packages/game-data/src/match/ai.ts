import type { BuildingRole, UnitRole } from '../factions/types.js';
import type { TechId } from '../research/technologies.js';
import type { ResourceId } from '../resources/definitions.js';
import type { UnitKind } from '../units/definitions.js';

/**
 * How well and how fast a computer player plays. It never sees or earns more than a
 * human: difficulty only sets how often it acts and how much it does at once.
 */
export interface AiDifficultyDefinition {
  name: string;
  /** Seconds between two of its decisions (a whole number of half seconds). */
  thinkSeconds: number;
  /** The most commands it gives in one decision. */
  commandsPerThink: number;
  /** The share of its personality's serfs it recruits. */
  serfShare: number;
  /** Buildings of its build order it has under construction at once. */
  maxSites: number;
  /** Serfs it puts on one site (never more than the building allows). */
  buildersPerSite: number;
  /** Seconds it lets pass after starting a building before starting the next. */
  buildPauseSeconds: number;
  /** The most soldiers and siege engines it keeps (heroes not counted). */
  maxSoldiers: number;
  /** Units it keeps queued at each training building. */
  queuePerBuilding: number;
  /** It sends no attack on a player before this many seconds (give or take a minute). */
  firstAttackSeconds: number;
  /** Multiplies its personality's attack strength. */
  attackScale: number;
  /** It attacks a camp once it is this many times as strong as it thinks the camp is. */
  campMargin: number;
  /**
   * It calls an attack off when the enemy in sight around it is this many times stronger
   * than what is left of it; null: it never does.
   */
  retreatRatio: number | null;
  /** Whether its attacks storm a Town Hall they get at (before the endgame, too). */
  storms: boolean;
  /** In a fight it turns everyone on the enemy closest to falling. */
  focusFire: boolean;
  /** It trains more of what beats what it has seen of the enemy. */
  countersEnemy: boolean;
  /** Seeing enemy fliers (or where they are trained), it trains more archers and builds a tower (Easy does not). */
  answersAir: boolean;
  /**
   * How its heroes use abilities (null: not at all): an area spell wants `minTargets`
   * enemies caught (or all of a smaller fight), a boost `minAllies` of its own fighting.
   */
  heroCasting: { minTargets: number; minAllies: number } | null;
  /** A hero below this share of its health falls back until it has recovered (0: never). */
  heroRetreatShare: number;
  /** Seconds a hero lies fallen before it sends someone to revive it. */
  reviveDelaySeconds: number;
}

export const AI_DIFFICULTIES = {
  easy: {
    name: 'Easy',
    thinkSeconds: 3,
    commandsPerThink: 2,
    serfShare: 0.75,
    maxSites: 2,
    buildersPerSite: 3,
    buildPauseSeconds: 45,
    maxSoldiers: 14,
    queuePerBuilding: 1,
    firstAttackSeconds: 840,
    attackScale: 0.7,
    campMargin: 1.35,
    storms: false,
    retreatRatio: null,
    focusFire: false,
    countersEnemy: false,
    answersAir: false,
    heroCasting: null,
    heroRetreatShare: 0,
    reviveDelaySeconds: 90,
  },
  normal: {
    name: 'Normal',
    thinkSeconds: 1,
    commandsPerThink: 5,
    serfShare: 1,
    maxSites: 2,
    buildersPerSite: 3,
    buildPauseSeconds: 10,
    maxSoldiers: 28,
    queuePerBuilding: 2,
    firstAttackSeconds: 600,
    attackScale: 1,
    campMargin: 1.35,
    storms: true,
    retreatRatio: 1.6,
    focusFire: false,
    countersEnemy: false,
    answersAir: true,
    heroCasting: { minTargets: 2, minAllies: 2 },
    heroRetreatShare: 0.3,
    reviveDelaySeconds: 20,
  },
  hard: {
    name: 'Hard',
    thinkSeconds: 0.5,
    commandsPerThink: 10,
    serfShare: 1,
    maxSites: 3,
    buildersPerSite: 4,
    buildPauseSeconds: 0,
    maxSoldiers: 40,
    queuePerBuilding: 2,
    firstAttackSeconds: 510,
    attackScale: 1.35,
    campMargin: 1.3,
    storms: true,
    retreatRatio: 1.35,
    focusFire: true,
    countersEnemy: true,
    answersAir: true,
    // It waits for a spell to be worth more, and a boost for a real fight.
    heroCasting: { minTargets: 3, minAllies: 4 },
    heroRetreatShare: 0.35,
    reviveDelaySeconds: 0,
  },
} as const satisfies Record<string, AiDifficultyDefinition>;

export type AiDifficultyId = keyof typeof AI_DIFFICULTIES;

/**
 * What a seat can switch off in its computer player. Defending its base can't be.
 *
 * - `economy`: recruiting serfs and sending them to gather
 * - `building`: new buildings, builders for its sites and repairs
 * - `walls`: its personality's wall
 * - `training`: soldiers, siege engines and tower upgrades
 * - `research`: technologies at its Library (what it starts with stays)
 * - `heroes`: abilities, falling back and revival (its heroes still march with the army)
 * - `camps`: expeditions against the guards of a deposit
 * - `shrines`: expeditions to take (or take back) a shrine (also off with `attacks`)
 * - `attacks`: expeditions against another player
 * - `scouting`: sending a soldier to look for the enemy
 * - `trading`: a Market and trading at it when stuck on ore it can't mine
 */
export const AI_BEHAVIORS = [
  'economy',
  'building',
  'walls',
  'training',
  'research',
  'heroes',
  'camps',
  'shrines',
  'attacks',
  'scouting',
  'trading',
] as const;

export type AiBehavior = (typeof AI_BEHAVIORS)[number];

/**
 * How one seat's computer player departs from its difficulty and personality (for a
 * mission, say: one that attacks late, keeps a small army or only holds its ground). The
 * values given replace those of the same name; the rest stay. `AI_RULES` still apply, the
 * endgame's too. How often it thinks can't be changed: the think intervals are chosen so
 * that two computer players never think on the same tick.
 */
export interface AiOverrides {
  difficulty?: Partial<Omit<AiDifficultyDefinition, 'name' | 'thinkSeconds'>>;
  personality?: Partial<Omit<AiPersonalityDefinition, 'name'>> & {
    /** The technologies it researches instead of its faction's list for its personality. */
    research?: readonly TechId[];
  };
  off?: readonly AiBehavior[];
}

/** What serfs can gather by hand. */
export type GatheredResource = Extract<ResourceId, 'wood' | 'stone'>;

/**
 * The foot soldiers a computer player trains, and its siege engines, by role: each faction
 * fills a role with its own unit (`FACTIONS`, `unitOfRole`), so a personality's shares mean
 * the same for every faction.
 */
export type ArmyRole = Extract<UnitRole, 'frontline' | 'pike' | 'ranged'>;
export type SiegeRole = Extract<UnitRole, 'siegeRam' | 'siegeRanged'>;

/** What a unit is worth in a fight, as computer players reckon it (at full health). */
export const AI_UNIT_STRENGTH = {
  serf: 0,
  worker: 0,
  swordsman: 12,
  spearman: 9,
  archer: 8,
  ram: 8,
  catapult: 12,
  commander: 32,
  archmage: 26,
  pathfinder: 26,
  peon: 0,
  peonWorker: 0,
  grunt: 11,
  axethrower: 8,
  brute: 20,
  warchief: 32,
  shaman: 26,
  skeletonWarrior: 11,
  skeletonMinion: 5,
  skeletonArcher: 8,
  orcGrunt: 14,
  orcThrower: 9,
  orcBrute: 32,
  wyvern: 28,
  dragon: 150,
} as const satisfies Record<UnitKind, number>;

/**
 * A computer player's wall: a diagonal front `distance` from its Town Hall toward the
 * middle of the map, reaching `halfFront` (along each axis) to both sides, with a flank
 * of `flank` bent back from each end, and a gate on the way through.
 */
export interface AiWallDefinition {
  building: Extract<BuildingRole, 'wall1' | 'wall2'>;
  distance: number;
  halfFront: number;
  flank: number;
  /** It starts on it once it has this many towers. */
  afterTowers: number;
}

/**
 * When a computer player calls its army home while its base is attacked: `always`, as
 * soon as the attackers are worth `minThreat` (a lone scout isn't); `outmatched`, when
 * the soldiers at home are worth less than `homeRatio` times the attackers;
 * `nearlyLost`, only when attackers are at its Town Hall and that is below
 * `townHallShare` of its health.
 */
export type AiRecallRule =
  | { when: 'always'; minThreat: number }
  | { when: 'outmatched'; homeRatio: number }
  | { when: 'nearlyLost'; townHallShare: number };

/** What a computer player prefers to do. */
export interface AiPersonalityDefinition {
  name: string;
  /** Serfs it wants (as far as housing and food allow). */
  serfs: number;
  /** How its gathering serfs are shared out, as weights. */
  gather: Readonly<Record<GatheredResource, number>>;
  /** Stock it likes to have beyond its next building's cost: shortages pull serfs over. */
  reserve: Readonly<Record<GatheredResource, number>>;
  /** How its foot soldiers are shared out, as weights. */
  army: Readonly<Record<ArmyRole, number>>;
  /** Siege engines it builds once it knows of an enemy base. */
  siege: Readonly<Record<SiegeRole, number>>;
  /**
   * How many fliers (the faction's `air` unit) it keeps: none for a faction without one.
   * Its build order says when it builds the faction's flier-training building.
   */
  air: number;
  /** The share of its difficulty's soldier limit it keeps (1: all of it). */
  armyScale: number;
  /** Units it queues at a training building beyond its difficulty's number. */
  extraQueue: number;
  /** Multiplies the difficulty's time of the first attack on a player. */
  attackTimeScale: number;
  /** It never attacks a player before this many seconds, whatever its difficulty. */
  attackNotBeforeSeconds: number;
  /** Whether it clears every camp near home before it attacks a player. */
  campsFirst: boolean;
  /**
   * Whether an attack that is strong enough sets out even when it knows of no enemy
   * building yet, to look for one itself (others only do when their army can't grow).
   */
  marchesBlind: boolean;
  /** Seconds it waits after an attack before it sends the next. */
  attackPauseSeconds: number;
  /** When an attack on its base brings the army back from where it is. */
  recall: AiRecallRule;
  /**
   * For each enemy tower it knows of covering its target, how much more strength an attack
   * waits for (not Easy's, nor in the endgame): small armies only feed a fortress.
   */
  coverStrength: number;
  /** How far toward the middle of the map it builds its towers. */
  towerDistance: number;
  /** The wall it builds across the way to its village, or null: none. */
  wall: AiWallDefinition | null;
  /** Strength (`AI_UNIT_STRENGTH`) it gathers for its first attack on a player... */
  attackStrength: number;
  /** ...and how much more each further one takes. */
  attackGrowth: number;
  /**
   * What it upgrades its towers to, when it can spare it, one step at a time along the
   * way there...
   */
  towerUpgrade: BuildingRole | null;
  /** ...and how many of them at most. */
  maxUpgrades: number;
  /**
   * Whether its attacks go for the enemy's farms, mills and mines (until the endgame)
   * rather than straight for the Town Hall.
   */
  raidsEconomy: boolean;
  /**
   * The buildings it wants, most important first. The n-th mention of a building means
   * it wants n of them, so the list includes what the starting village already has, and
   * whatever is destroyed is rebuilt in this order. Houses aren't listed: it builds them
   * whenever housing runs short. Mines wait until it has seen their deposit unguarded.
   */
  buildOrder: readonly BuildingRole[];
}

export const AI_PERSONALITIES = {
  // In between: a few towers, an army of every kind, attacks now and then.
  balanced: {
    name: 'Balanced',
    serfs: 16,
    gather: { wood: 3, stone: 2 },
    reserve: { wood: 15, stone: 10 },
    army: { frontline: 3, pike: 3, ranged: 4 },
    siege: { siegeRam: 2, siegeRanged: 1 },
    air: 2,
    armyScale: 1,
    extraQueue: 0,
    attackTimeScale: 1,
    attackNotBeforeSeconds: 0,
    campsFirst: true,
    marchesBlind: false,
    attackPauseSeconds: 90,
    recall: { when: 'outmatched', homeRatio: 1.2 },
    attackStrength: 150,
    attackGrowth: 30,
    coverStrength: 18,
    towerDistance: 22,
    wall: null,
    towerUpgrade: null,
    maxUpgrades: 0,
    raidsEconomy: false,
    buildOrder: [
      'lumbermill',
      'mill',
      'field',
      'field',
      'bakery',
      'field',
      'quarry',
      'rangedTraining',
      'goldMine',
      'ironMine',
      'meleeTraining',
      'library',
      'tower1',
      'storage',
      'tower1',
      'airTraining',
      'field',
      'mill',
      'lumbermill',
      'field',
      'bakery',
      'tower1',
      'siegeTraining',
      'field',
    ],
  },
  // No towers: more barracks and ranges, attacks early, small and again and again.
  aggressive: {
    name: 'Aggressive',
    serfs: 16,
    gather: { wood: 3, stone: 1 },
    reserve: { wood: 10, stone: 6 },
    army: { frontline: 3, pike: 5, ranged: 3 },
    siege: { siegeRam: 2, siegeRanged: 0 },
    air: 1,
    armyScale: 1.25,
    extraQueue: 1,
    attackTimeScale: 0.7,
    recall: { when: 'nearlyLost', townHallShare: 0.6 },
    attackNotBeforeSeconds: 0,
    campsFirst: false,
    marchesBlind: true,
    attackPauseSeconds: 30,
    attackStrength: 170,
    attackGrowth: 20,
    coverStrength: 6,
    towerDistance: 22,
    wall: null,
    towerUpgrade: null,
    maxUpgrades: 0,
    raidsEconomy: true,
    buildOrder: [
      'lumbermill',
      'mill',
      'field',
      'field',
      'bakery',
      'rangedTraining',
      'meleeTraining',
      'ironMine',
      'field',
      'meleeTraining',
      'quarry',
      'goldMine',
      'library',
      'airTraining',
      'field',
      'bakery',
      'rangedTraining',
      'lumbermill',
      'storage',
      'field',
      'mill',
      'siegeTraining',
    ],
  },
  // A ring of towers behind a wall; one big, late attack with catapults.
  defensive: {
    name: 'Defensive',
    serfs: 15,
    gather: { wood: 3, stone: 2 },
    reserve: { wood: 15, stone: 14 },
    army: { frontline: 3, pike: 2, ranged: 5 },
    siege: { siegeRam: 1, siegeRanged: 2 },
    air: 2,
    armyScale: 0.6,
    extraQueue: 0,
    attackTimeScale: 2.2,
    recall: { when: 'always', minThreat: 16 },
    attackNotBeforeSeconds: 1620,
    campsFirst: true,
    marchesBlind: false,
    attackPauseSeconds: 420,
    attackStrength: 230,
    attackGrowth: 40,
    coverStrength: 18,
    towerDistance: 22,
    wall: { building: 'wall1', distance: 36, halfFront: 14, flank: 8, afterTowers: 2 },
    towerUpgrade: 'towerRanged',
    maxUpgrades: 1,
    raidsEconomy: false,
    // Its fortress first, then the catapults for its one big attack.
    buildOrder: [
      'lumbermill',
      'mill',
      'field',
      'field',
      'bakery',
      'quarry',
      'field',
      'rangedTraining',
      'tower1',
      'ironMine',
      'goldMine',
      'library',
      'tower1',
      'storage',
      'field',
      'tower1',
      'tower1',
      'meleeTraining',
      'tower1',
      'field',
      'lumbermill',
      'tower1',
      'bakery',
      'tower1',
      'mill',
      'tower1',
      'siegeTraining',
      'tower1',
      'airTraining',
      'field',
      'tower1',
    ],
  },
} as const satisfies Record<string, AiPersonalityDefinition>;

export type AiPersonalityId = keyof typeof AI_PERSONALITIES;

export const isAiDifficultyId = (id: string): id is AiDifficultyId =>
  Object.hasOwn(AI_DIFFICULTIES, id);

export const isAiPersonalityId = (id: string): id is AiPersonalityId =>
  Object.hasOwn(AI_PERSONALITIES, id);

/** Rules every computer player follows, whatever its difficulty. */
export const AI_RULES = {
  /** It builds a house when fewer than this many places are free. */
  freeHousing: 4,
  /** With a mine, it recruits no serf that would leave less food than this. */
  mineFoodReserve: 8,
  /** It repairs a building that has lost at least this share of its health... */
  repairAtShare: 0.1,
  /** ...with this many serfs, once no enemy is within `dangerRadius` of it. */
  repairers: 2,
  /** Serfs and buildings stay this far from where it saw enemies. */
  dangerRadius: 18,
  /** Seconds it remembers where it saw enemies (when it can't look again). */
  dangerMemorySeconds: 120,
  /** The most of its serfs it has building at once, so the others keep gathering. */
  builderShare: 0.4,
  /** After finding no room for a building, seconds until it looks again. */
  retrySeconds: 45,
  /** Gatherers move over once a resource has this many times the stock it wants. */
  surplusFactor: 3,
  /** Where it gathers once the home ground (`HOME_RADIUS`) has nothing left. */
  farGatherRadius: 70,
  /** Until it has this many soldiers, training doesn't wait for what it saves up for. */
  openingArmy: 5,
  /**
   * An attack whose army sees the enemy Town Hall this close, with at least
   * `stormStrength` left, goes straight for it: the Town Hall decides the game.
   */
  stormRadius: 24,
  stormStrength: 90,
  /**
   * From this many minutes on a match must come to an end: no computer player waits
   * between attacks, calls one off as outmatched or asks more of an attack than its first;
   * every one calls its army home only when its Town Hall is below `endgameRecallShare`
   * (except a personality that always recalls, which goes on doing so);
   * each may keep `endgameArmy` times the soldiers and builds at least as fast as
   * Normal; even Easy storms a Town Hall, and `endgameStormStrength` is enough to.
   */
  endgameMinutes: 25,
  endgameArmy: 1.4,
  endgameRecallShare: 0.5,
  endgameStormStrength: 40,
  /** The soldier limit in the endgame is never below this (small limits can't end it). */
  endgameMinArmy: 26,
  /** Seeing an enemy flier (or the building that trains them), it makes sure it has at least this many towers... */
  airTowers: 2,
  /** ...and this many archery ranges (the Orcs' one Warcamp trains everything, so a second Warcamp). */
  airRanges: 1,
  /**
   * Knowing of this many enemy towers, a computer player (Easy excepted) builds this many
   * more catapults than its personality's: they outrange every tower.
   */
  fortifiedTowers: 4,
  extraCatapults: 2,
  /** Food training leaves in the stock. */
  trainFoodReserve: 4,
  /**
   * Stuck on ore it can't mine, it buys at most this dear (thousandths of the normal
   * price), so it waits while its own trades have pushed the price up.
   */
  tradeMaxPrice: 1300,
  /**
   * What it takes a camp it has never seen to be worth: low enough that the starting
   * heroes and the archers the starting gold pays for set out against one on any
   * difficulty (their bounties pay for what comes after).
   */
  unknownCamp: 70,
  /** Each time a camp beats it off, it wants this much more of a margin. */
  campCaution: 0.3,
  /**
   * What it takes the guards of a shrine it has never had in sight to be worth (about the
   * middle camp of Four Corners), and the least it sends to one it saw unguarded. Its
   * `campMargin` and `campCaution` apply as for a camp.
   */
  unknownShrine: 200,
  shrineMinStrength: 40,
  /** Its army stands this far from a shrine's middle, on its own side (inside the ring). */
  shrineStand: 5,
  /** Deposits this close to a shrine its side holds count as its surroundings for mines. */
  shrineMineRadius: 25,
  /** Its army waits this far from its Town Hall, toward the middle of the map. */
  rallyDistance: 13,
  /** Enemies this close to one of its buildings are an attack on its base... */
  defendRadius: 20,
  /** ...except monsters this close to a deposit: they are only guarding it. */
  campRadius: 15,
  /** Marches shorter than this go straight; longer ones keep to the inner ring... */
  directMarch: 90,
  /** ...a square this share of the map's size from its middle. */
  innerShare: 0.14,
  /** An army marches in hops this long, waiting for its slower units at each. */
  marchHop: 24,
  /** The share of an army that has to have caught up before it moves on. */
  togetherShare: 0.75,
  /** A unit this close to where the army is going has arrived. */
  arrived: 9,
  /** Seconds it waits for stragglers before moving on without them. */
  waitSeconds: 25,
  /** Seconds after which it gives an attack up. */
  attackSeconds: 360,
  /** Enemies this close to its army count in its judgement of a fight. */
  fightRadius: 16,
  /** What a tower is worth to it as an enemy. */
  towerStrength: 25,
  /** It gives up an attack that has lost this share of its strength. */
  brokenShare: 0.7,
  /** An attack on a player also counts as ready when it can't grow any further. */
  fullArmyShare: 0.9,
  /** Seconds before it sends a scout again. */
  scoutPauseSeconds: 90,
  /** A target with allies this close to it is preferred by this many units of distance. */
  allyPull: { radius: 35, bonus: 40 },
  /** A resting hero goes back to war once it has this share of its health again. */
  heroReturnShare: 0.9,
  /** Enemies this close to a hero are its fight; as close to a grave, they hold it. */
  heroFightRadius: 14,
  /** A grave this close to the Town Hall is revived by a serf; farther ones by soldiers... */
  reviveHomeRadius: 40,
  /** ...this many of them. */
  reviveEscort: 3,
  /** Those at a grave are within this of it (revival wants one very close). */
  graveSpread: 3,
  /** Seconds after which it gives a revival up, and before it tries again. */
  reviveTimeoutSeconds: 180,
  revivePauseSeconds: 90,
  /** How far around its spot toward the middle it looks for room for a tower. */
  towerRadius: 16,
  /** Seconds between its looks at its wall, and the fewest segments it waits to afford. */
  wallCheckSeconds: 15,
  wallBatch: 4,
} as const;
