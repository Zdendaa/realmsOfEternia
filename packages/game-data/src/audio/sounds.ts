import type { SoundFileId } from './files.js';
import type { SoundDefinition } from './types.js';
import {
  ORC_ORDER_VOICE_LINES,
  WYVERN_VOICE_LINES,
  ORC_SELECT_VOICE_LINES,
  ORDER_VOICE_LINES,
  SELECT_VOICE_LINES,
  WORK_DONE_VOICE_LINES,
} from './voiceLines.js';

/** Where the audio files are served from, under the client's base URL. */
export const SOUND_ROOT = 'assets/audio';

/**
 * What the game plays: the interface (S.1), combat and the world (S.3), work (S.4),
 * acknowledgements and alerts (S.5), ambience (S.6).
 */
export const SOUNDS = {
  uiClick: {
    category: 'ui',
    files: ['ui/click_1.ogg'],
    volume: 0.6,
    priority: 40,
    cooldownMs: 40,
    maxInstances: 2,
  },
  uiHover: {
    category: 'ui',
    files: ['ui/hover_1.ogg'],
    volume: 0.18,
    priority: 10,
    cooldownMs: 90,
    maxInstances: 1,
  },
  uiOpen: {
    category: 'ui',
    files: ['ui/open_1.ogg'],
    volume: 0.5,
    priority: 40,
    cooldownMs: 100,
    maxInstances: 1,
  },
  uiClose: {
    category: 'ui',
    files: ['ui/close_1.ogg'],
    volume: 0.5,
    priority: 40,
    cooldownMs: 100,
    maxInstances: 1,
  },
  /** An order or a placement the rules refuse. */
  uiError: {
    category: 'ui',
    files: ['ui/error_1.ogg'],
    volume: 0.6,
    priority: 60,
    cooldownMs: 250,
    maxInstances: 1,
  },
  uiNoResources: {
    category: 'ui',
    files: ['ui/no_resources_1.ogg'],
    volume: 0.6,
    priority: 60,
    cooldownMs: 400,
    maxInstances: 1,
  },
  placeBuilding: {
    category: 'ui',
    files: ['ui/place_1.ogg'],
    volume: 0.8,
    priority: 70,
    cooldownMs: 80,
    maxInstances: 2,
  },
  /**
   * Something queued or ordered at a building (training, research, an upgrade): for
   * now the quiet blip of selecting, instead of an arcade-like confirm sound.
   */
  queueUnit: {
    category: 'ui',
    files: ['ui/select.ogg'],
    volume: 0.5,
    priority: 55,
    cooldownMs: 80,
    maxInstances: 2,
  },
  /** Cancelling: the same quiet blip. */
  cancel: {
    category: 'ui',
    files: ['ui/select.ogg'],
    volume: 0.5,
    priority: 55,
    cooldownMs: 80,
    maxInstances: 2,
  },
  /** Bows and crossbows: a soft whoosh, picked by ear until there is a bow recording. */
  bowShot: {
    category: 'combat',
    files: ['combat/shot_arrow.wav'],
    volume: 0.45,
    priority: 25,
    cooldownMs: 70,
    maxInstances: 2,
    gapMs: 220,
  },
  magicShot: {
    category: 'combat',
    files: ['combat/magic_shot_1.ogg'],
    volume: 0.4,
    priority: 26,
    cooldownMs: 120,
    maxInstances: 2,
    gapMs: 300,
  },
  fireShot: {
    category: 'combat',
    files: ['combat/fire_1.ogg'],
    volume: 0.45,
    priority: 28,
    cooldownMs: 150,
    maxInstances: 2,
    gapMs: 300,
  },
  /** A catapult’s shot: a heavy swoosh, picked by ear. */
  catapultShot: {
    category: 'combat',
    files: ['combat/shot_catapult.wav'],
    volume: 0.8,
    priority: 50,
    cooldownMs: 150,
    maxInstances: 2,
    gapMs: 200,
  },
  /** A catapult’s rock landing (and the Sapper Charge): picked by ear. */
  rockImpact: {
    category: 'combat',
    files: ['combat/rock_landing.ogg'],
    volume: 0.9,
    priority: 60,
    cooldownMs: 100,
    maxInstances: 3,
    gapMs: 200,
  },
  fireBurst: {
    category: 'combat',
    files: ['combat/fire_1.ogg'],
    volume: 0.7,
    priority: 45,
    cooldownMs: 150,
    maxInstances: 2,
    gapMs: 300,
  },
  ramHit: {
    category: 'combat',
    files: ['combat/ram_2.ogg'],
    volume: 0.9,
    priority: 55,
    cooldownMs: 150,
    maxInstances: 2,
    gapMs: 600,
  },
  /**
   * A short dying cry for humans. The only recording in hand is a woman's (Sonniss), so it is a
   * stand-in for soldiers; a male one is to be downloaded. Quiet, and never louder in a crowd.
   */
  deathHuman: {
    category: 'combat',
    files: ['combat/death_human.wav'],
    volume: 0.5,
    priority: 65,
    cooldownMs: 90,
    maxInstances: 1,
    gapMs: 500,
    mergeDbCap: 0,
  },
  /** A stand-in: a dry wooden clatter, not recorded bones. */
  deathSkeleton: {
    category: 'combat',
    files: ['combat/death_bones_1.ogg'],
    volume: 0.5,
    priority: 62,
    cooldownMs: 90,
    maxInstances: 1,
    gapMs: 500,
    mergeDbCap: 0,
  },
  /** An Orc dying (grunts, peons, shamans and the wild orcs): the orc voice pack's cry. */
  deathOrc: {
    category: 'combat',
    files: ['combat/death_orc.m4a'],
    volume: 0.5,
    priority: 64,
    cooldownMs: 90,
    maxInstances: 1,
    gapMs: 500,
    mergeDbCap: 0,
  },
  /** A big Orc dying (Brute, Warchief): a lower cry from the same pack. */
  deathOrcBig: {
    category: 'combat',
    files: ['combat/death_orc_big.m4a'],
    volume: 0.55,
    priority: 66,
    cooldownMs: 90,
    maxInstances: 1,
    gapMs: 500,
    mergeDbCap: 0,
  },
  /** A Wyvern dying: a high creature cry. */
  deathWyvern: {
    category: 'combat',
    files: ['combat/death_wyvern.m4a'],
    volume: 0.5,
    priority: 64,
    cooldownMs: 90,
    maxInstances: 1,
    gapMs: 500,
    mergeDbCap: 0,
  },
  siegeWreck: {
    category: 'combat',
    files: ['combat/wreck_1.ogg'],
    volume: 0.85,
    priority: 68,
    cooldownMs: 150,
    maxInstances: 2,
  },
  spellCast: {
    category: 'combat',
    files: ['combat/spell_cast_1.wav'],
    volume: 0.75,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** A hero’s ability: a blade sliding, picked by ear. */
  heroCast: {
    category: 'combat',
    files: ['combat/hero_cast.wav'],
    volume: 0.75,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** The Warchief’s War Cry: a roar. */
  castWarCry: {
    category: 'combat',
    files: ['combat/war_cry.m4a'],
    volume: 0.85,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** The Warchief’s Stomp: a heavy slam. */
  castStomp: {
    category: 'combat',
    files: ['combat/stomp.m4a'],
    volume: 0.9,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** The Warchief’s Bloodlust: a rage howl. */
  castBloodlust: {
    category: 'combat',
    files: ['combat/bloodlust.m4a'],
    volume: 0.85,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** The Shaman’s Lightning: an electric crack. */
  castLightning: {
    category: 'combat',
    files: ['combat/lightning.m4a'],
    volume: 0.7,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** The Shaman’s Hex: a dark breath. */
  castHex: {
    category: 'combat',
    files: ['combat/hex.m4a'],
    volume: 0.6,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** The Shaman’s Spirit Heal: a soft chime. */
  castSpiritHeal: {
    category: 'combat',
    files: ['combat/spirit_heal.m4a'],
    volume: 0.55,
    priority: 75,
    cooldownMs: 100,
    maxInstances: 3,
  },
  /** An axe leaving an Axethrower’s hand (the hit is the blade's). */
  axeThrow: {
    category: 'combat',
    files: ['combat/axe_throw.m4a'],
    volume: 0.5,
    priority: 25,
    cooldownMs: 70,
    maxInstances: 2,
    gapMs: 220,
  },
  /** The cave dragon waking, at its lair. */
  dragonRoar: {
    category: 'combat',
    files: ['combat/dragon_roar.m4a'],
    volume: 1,
    priority: 90,
    cooldownMs: 3000,
    maxInstances: 1,
  },
  /** The cave dragon dead. */
  dragonDeath: {
    category: 'combat',
    files: ['combat/dragon_death.m4a'],
    volume: 1,
    priority: 90,
    cooldownMs: 3000,
    maxInstances: 1,
  },
  collapseWood: {
    category: 'world',
    files: ['world/collapse_wood_3.ogg'],
    volume: 1,
    priority: 80,
    cooldownMs: 200,
    maxInstances: 3,
  },
  collapseStone: {
    category: 'world',
    files: ['world/collapse_stone_1.ogg'],
    volume: 1,
    priority: 82,
    cooldownMs: 200,
    maxInstances: 3,
  },
  siteStarted: {
    category: 'world',
    files: ['world/site_1.ogg'],
    volume: 0.6,
    priority: 35,
    cooldownMs: 150,
    maxInstances: 2,
  },
  buildingComplete: {
    category: 'world',
    files: ['world/built_1.ogg'],
    volume: 0.5,
    priority: 70,
    cooldownMs: 600,
    maxInstances: 1,
  },
  /** An Orc Warcamp finished: war drums (instead of the generic chime). */
  builtWarcamp: {
    category: 'world',
    files: ['world/warcamp_drums.m4a'],
    volume: 0.6,
    priority: 70,
    cooldownMs: 600,
    maxInstances: 1,
  },
  /** An Orc Burrow finished: a boar’s grunt. */
  builtBurrow: {
    category: 'world',
    files: ['world/boar_burrow.m4a'],
    volume: 0.6,
    priority: 70,
    cooldownMs: 600,
    maxInstances: 1,
  },
  /** An Orc Boar Pen finished: a boar’s grunt. */
  builtBoarPen: {
    category: 'world',
    files: ['world/boar_pen.m4a'],
    volume: 0.6,
    priority: 70,
    cooldownMs: 600,
    maxInstances: 1,
  },
  unitTrained: {
    category: 'world',
    files: ['world/trained_1.ogg'],
    volume: 0.4,
    priority: 60,
    cooldownMs: 600,
    maxInstances: 1,
  },
  researchComplete: {
    category: 'world',
    files: ['world/researched_1.ogg'],
    volume: 0.5,
    priority: 72,
    cooldownMs: 600,
    maxInstances: 1,
  },
  heroLevelUp: {
    category: 'world',
    files: ['world/level_up_1.ogg'],
    volume: 0.55,
    priority: 74,
    cooldownMs: 500,
    maxInstances: 1,
  },
  heroRevived: {
    category: 'world',
    files: ['world/hero_back_1.ogg'],
    volume: 0.55,
    priority: 78,
    cooldownMs: 1000,
    maxInstances: 1,
  },
  axeChop: {
    category: 'work',
    files: ['work/chop_1.ogg'],
    volume: 0.3,
    priority: 14,
    cooldownMs: 90,
    maxInstances: 3,
  },
  pickStone: {
    category: 'work',
    files: ['work/mine.ogg'],
    volume: 0.28,
    priority: 13,
    cooldownMs: 90,
    maxInstances: 3,
  },
  hammerBuild: {
    category: 'work',
    files: ['work/hammer_1.ogg'],
    volume: 0.26,
    priority: 15,
    cooldownMs: 90,
    maxInstances: 3,
  },
  treeFall: {
    category: 'work',
    files: ['work/tree_fall_1.ogg'],
    volume: 0.65,
    priority: 40,
    cooldownMs: 250,
    maxInstances: 2,
  },
  rockCrumble: {
    category: 'work',
    files: ['work/rock_crumble_1.ogg'],
    volume: 0.6,
    priority: 38,
    cooldownMs: 250,
    maxInstances: 2,
  },
  /** Your buildings or villagers are attacked out of view: church bells, picked by ear. */
  alertSettlement: {
    category: 'alerts',
    files: ['alerts/alarm_bell.m4a'],
    volume: 0.9,
    priority: 90,
    cooldownMs: 3000,
    maxInstances: 1,
  },
  /** Your soldiers are attacked out of view. A stand-in: a bell rung twice. */
  alertArmy: {
    category: 'alerts',
    files: ['alerts/bell_mid_1.ogg'],
    volume: 0.8,
    priority: 86,
    cooldownMs: 3000,
    maxInstances: 1,
    pattern: [
      { at: 0, rate: 0.95 },
      { at: 0.35, rate: 0.95 },
    ],
  },
  /** A stand-in: a low bell. */
  alertHeroFell: {
    category: 'alerts',
    files: ['world/hero_fell_1.ogg'],
    volume: 0.85,
    priority: 93,
    cooldownMs: 1000,
    maxInstances: 1,
    pattern: [{ at: 0, rate: 0.72 }],
  },
  /** A mission’s wave sets out, or the cave dragon wakes: one war horn call. */
  alertWave: {
    category: 'alerts',
    files: ['alerts/war_horn_1.m4a'],
    volume: 0.9,
    priority: 95,
    cooldownMs: 3000,
    maxInstances: 1,
  },
  /** An army marches out to attack (the local player's attack-move): the same call, rarer and lower. */
  warHorn: {
    category: 'alerts',
    files: ['alerts/war_horn_1.m4a'],
    volume: 0.7,
    priority: 60,
    cooldownMs: 20000,
    maxInstances: 1,
  },
  /** The housing has filled up. */
  alertHousing: {
    category: 'alerts',
    files: ['alerts/housing_1.ogg'],
    volume: 0.6,
    priority: 70,
    cooldownMs: 3000,
    maxInstances: 1,
    pattern: [
      { at: 0, rate: 0.8 },
      { at: 0.28, rate: 0.7 },
    ],
  },
  /** A stand-in: a short jingle three times, rising. */
  stingerVictory: {
    category: 'alerts',
    files: ['alerts/fanfare_1.ogg'],
    volume: 0.8,
    priority: 100,
    cooldownMs: 5000,
    maxInstances: 1,
    pattern: [
      { at: 0, rate: 1 },
      { at: 0.9, rate: 1.125 },
      { at: 1.8, rate: 1.333 },
    ],
  },
  /** A stand-in: a bell three times, falling. */
  stingerDefeat: {
    category: 'alerts',
    files: ['world/hero_fell_1.ogg'],
    volume: 0.9,
    priority: 100,
    cooldownMs: 5000,
    maxInstances: 1,
    pattern: [
      { at: 0, rate: 0.75 },
      { at: 1.3, rate: 0.63 },
      { at: 2.6, rate: 0.5 },
    ],
  },
  /** Selecting a building: one short click. */
  buildingSelect: {
    category: 'ui',
    files: ['ui/select.ogg'],
    volume: 0.5,
    priority: 50,
    cooldownMs: 150,
    maxInstances: 1,
  },
  /** Units greeting the player as they are selected (`voiceLines.ts`). */
  unitGreeting: {
    category: 'voice',
    files: SELECT_VOICE_LINES,
    volume: 0.7,
    priority: 50,
    // Selecting again and again isn’t met by a stream of greetings.
    cooldownMs: 2000,
    maxInstances: 1,
  },
  /** Units told to move or attack answer (`voiceLines.ts`). It cuts a greeting short. */
  unitOrder: {
    category: 'voice',
    files: ORDER_VOICE_LINES,
    volume: 0.7,
    priority: 55,
    // Nearly every order is answered; click spam is held back in the client.
    cooldownMs: 1000,
    maxInstances: 1,
    // Some lines last longer than the cooldown: the next order cuts them short.
    restarts: true,
  },
  /** The Orcs greeting as they are selected: same rules as the Humans'. */
  orcUnitGreeting: {
    category: 'voice',
    files: ORC_SELECT_VOICE_LINES,
    volume: 0.7,
    priority: 50,
    cooldownMs: 2000,
    maxInstances: 1,
  },
  /** The Orcs answering an order. */
  orcUnitOrder: {
    category: 'voice',
    files: ORC_ORDER_VOICE_LINES,
    volume: 0.7,
    priority: 55,
    cooldownMs: 1000,
    maxInstances: 1,
    restarts: true,
  },
  /** The Wyvern answering a selection or an order: a screech. */
  wyvernScreech: {
    category: 'voice',
    files: WYVERN_VOICE_LINES,
    volume: 0.6,
    priority: 52,
    cooldownMs: 2000,
    maxInstances: 1,
    restarts: true,
  },
  /** Work finished (`voiceLines.ts`). Ready, but nothing plays it yet. */
  workDone: {
    category: 'voice',
    files: WORK_DONE_VOICE_LINES,
    volume: 0.7,
    priority: 40,
    cooldownMs: 8000,
    maxInstances: 1,
  },
  /** Swords and axes: a sword’s slicing cut, picked by ear. */
  bladeHit: {
    category: 'combat',
    files: ['combat/hit_blade.wav'],
    volume: 0.6,
    priority: 40,
    cooldownMs: 120,
    maxInstances: 2,
    gapMs: 240,
  },
  /** Spears: a wooden shaft striking, picked by ear. */
  spearHit: {
    category: 'combat',
    files: ['combat/hit_spear.wav'],
    volume: 0.55,
    priority: 38,
    cooldownMs: 120,
    maxInstances: 2,
    gapMs: 280,
  },
  /** Arrows and bolts: a hit with a rattling shaft, picked by ear. */
  arrowHit: {
    category: 'combat',
    files: ['combat/hit_arrow.wav'],
    volume: 0.5,
    priority: 30,
    cooldownMs: 120,
    maxInstances: 2,
    gapMs: 240,
  },
  // Ambience layers, mixed by place (`ambience.ts`).
  /** Crickets and birds among trees. */
  ambForest: {
    category: 'ambient',
    files: ['ambient/forest_loop.m4a'],
    volume: 0.55,
    priority: 100,
    cooldownMs: 0,
    maxInstances: 1,
    loop: { start: 1, end: 29 },
  },
  /** Wind in grass, insects and birds, quiet: the bed heard everywhere. */
  ambMeadow: {
    category: 'ambient',
    files: ['ambient/meadow_loop.m4a'],
    volume: 0.2,
    priority: 100,
    cooldownMs: 0,
    maxInstances: 1,
    loop: { start: 1, end: 29 },
  },
  /** Slow wing beats: Wyverns near the camera (one loop however many fly). */
  ambWings: {
    category: 'ambient',
    files: ['ambient/wyvern_wings_loop.m4a'],
    volume: 0.35,
    priority: 100,
    cooldownMs: 0,
    maxInstances: 1,
    loop: { start: 1, end: 3 },
  },
  /** A dark drone: heard over the cave's floor. */
  ambCave: {
    category: 'ambient',
    files: ['ambient/cave_loop.m4a'],
    volume: 0.35,
    priority: 100,
    cooldownMs: 0,
    maxInstances: 1,
    loop: { start: 1, end: 22 },
  },
  /** Small waves on rock, by lakes. */
  ambWater: {
    category: 'ambient',
    files: ['ambient/water_loop.m4a'],
    volume: 0.5,
    priority: 100,
    cooldownMs: 0,
    maxInstances: 1,
    loop: { start: 1, end: 29 },
  },
} as const satisfies Record<string, SoundDefinition<SoundFileId>>;

export type SoundId = keyof typeof SOUNDS;
