import type { SoldierModel } from './characterPack.js';

/**
 * The Orcs' units (Phase C.8c, look pass 2026-12-13): Quaternius models and rig, one model
 * for each kind of orc so they tell apart at RTS zoom, dressed in code-built gear (the
 * client's `orcGear.ts`): a small crested Peon with sack and hammer, a skull-masked Grunt
 * with helmet and shield, a hulking Yeti-bodied Brute with a huge club, a tan Axethrower
 * with a quiver of axes, a horned and caped Warchief, a tiki-masked Shaman with a skull
 * staff. A player's orc shows its color on its mohawk and belt (`tint.team`: palette cells
 * found by measuring each model's UVs); `tint.profession` cells take the model's `skin`.
 * Files are relative to `CHARACTER_PACK.dir`.
 */

const GRID = [32, 32] as const;

const clips = (file: string, attack: string, work?: string) =>
  ({
    idle: { file, clip: 'Idle' },
    walk: { file, clip: 'Walk' },
    attack: { file, clip: attack },
    ready: { file, clip: 'Idle' },
    death: { file, clip: 'Death' },
    ...(work ? { work: { file, clip: work } } : {}),
  }) as const;

const ORC = 'monsters/Orc.glb';
const SKULL = 'monsters/Orc_Skull.glb';
const TRIBAL = 'monsters/Tribal.glb';
const YETI = 'monsters/Yeti.glb';
const MONKROOSE = 'monsters/Monkroose.glb';
const DRAGON = 'monsters/Dragon.glb';

/** Skin colors the Peons and Workers vary between: browns, greys, red-brown and slate, few greens. */
const PEON_SKINS = ['#8a6a4a', '#8d8a82', '#9a5a42', '#5f6c78', '#7a5a40', '#8f9a50'] as const;
/** The Grunts': greys and slate, red-brown, a green now and then. */
const GRUNT_SKINS = ['#6b7480', '#8a5240', '#7a7568', '#5a6470', '#8a6a4a', '#7d8a45'] as const;

export const ORC_PACK = {
  units: {
    // A hunched Monkroose in varied skin, big-eared: a worker with a sack and a hammer.
    peon: {
      model: MONKROOSE,
      hiddenMeshes: [],
      scale: 0.46,
      height: 2.98,
      animations: clips(MONKROOSE, 'Punch', 'Punch'),
      attackHitAt: 0.37,
      tint: { grid: GRID, team: [[4, 9]], profession: [[2, 9]] },
      skins: PEON_SKINS,
      weapons: [
        { weapon: 'tunicBuild', bone: 'Torso', job: 'build' },
        { weapon: 'tunicChop', bone: 'Torso', job: 'chop' },
        { weapon: 'tunicMine', bone: 'Torso', job: 'mine' },
        { weapon: 'tunicSack', bone: 'Torso', job: 'sack' },
        { weapon: 'hammer', bone: 'Middle1.R', job: 'build' },
        { weapon: 'orcAxe', bone: 'Middle1.R', job: 'chop' },
        { weapon: 'orcPickaxe', bone: 'Middle1.R', job: 'mine' },
        { weapon: 'sack', bone: 'Torso', job: 'sack' },
      ],
    },
    peonWorker: {
      model: MONKROOSE,
      hiddenMeshes: [],
      scale: 0.46,
      height: 2.98,
      animations: clips(MONKROOSE, 'Punch', 'Punch'),
      attackHitAt: 0.37,
      tint: { grid: GRID, team: [[4, 9]], profession: [[2, 9]] },
      skins: PEON_SKINS,
      weapons: [
        { weapon: 'tunicBuild', bone: 'Torso', job: 'build' },
        { weapon: 'tunicChop', bone: 'Torso', job: 'chop' },
        { weapon: 'tunicMine', bone: 'Torso', job: 'mine' },
        { weapon: 'tunicSack', bone: 'Torso', job: 'sack' },
        { weapon: 'hammer', bone: 'Middle1.R', job: 'build' },
        { weapon: 'orcAxe', bone: 'Middle1.R', job: 'chop' },
        { weapon: 'orcPickaxe', bone: 'Middle1.R', job: 'mine' },
        { weapon: 'sack', bone: 'Torso', job: 'sack' },
      ],
    },
    // The skull-masked orc with its club, an iron cap and a round shield.
    grunt: {
      model: SKULL,
      hiddenMeshes: [],
      scale: 0.56,
      height: 3.25,
      animations: clips(SKULL, 'Weapon'),
      attackHitAt: 0.36,
      tint: {
        grid: GRID,
        team: [
          [5, 12],
          [4, 12],
        ],
        profession: [[2, 12]],
      },
      skins: GRUNT_SKINS,
      weapons: [
        { weapon: 'orcHelmet', bone: 'Head' },
        { weapon: 'roundShield', bone: 'Torso' },
      ],
    },
    // The green orc in tan, hooded by a headband, with a quiver of throwing axes.
    axethrower: {
      model: ORC,
      hiddenMeshes: ['Orc_Weapon'],
      scale: 0.5,
      height: 3.2,
      animations: clips(ORC, 'Punch'),
      attackHitAt: 0.37,
      tint: {
        grid: GRID,
        team: [
          [8, 12],
          [4, 12],
        ],
        profession: [
          [2, 12],
          [3, 12],
        ],
      },
      skins: ['#b08a5a', '#8a6a4a', '#8d8a82', '#9a5a42'],
      weapons: [
        { weapon: 'headband', bone: 'Head' },
        { weapon: 'axeQuiver', bone: 'Torso' },
        { weapon: 'throwingAxe', bone: 'Middle1.R' },
      ],
    },
    // A hulking Yeti body in earthy brown, belly patch in the owner's color, a huge club.
    brute: {
      model: YETI,
      hiddenMeshes: [],
      scale: 0.72,
      height: 3.9,
      animations: clips(YETI, 'Weapon'),
      attackHitAt: 0.36,
      tint: {
        grid: GRID,
        team: [[4, 14]],
        profession: [
          [2, 14],
          [3, 14],
        ],
      },
      skins: ['#7d6a50', '#6d6a66', '#85503b', '#58616b'],
      weapons: [{ weapon: 'bigClub', bone: 'Middle1.R' }],
    },
    // The Warchief: a Skull orc a good deal bigger than a Grunt, in a horned helm and cloak.
    warchief: {
      model: SKULL,
      hiddenMeshes: [],
      scale: 0.9,
      height: 3.25,
      animations: clips(SKULL, 'Weapon'),
      attackHitAt: 0.36,
      tint: {
        grid: GRID,
        team: [
          [5, 12],
          [4, 12],
        ],
        profession: [[2, 12]],
      },
      skin: '#7a3f30',
      weapons: [
        { weapon: 'hornedHelm', bone: 'Head' },
        { weapon: 'warCape', bone: 'Torso' },
      ],
    },
    // The Shaman: the tiki-masked Tribal with a skull staff.
    shaman: {
      model: TRIBAL,
      hiddenMeshes: [],
      scale: 0.5,
      height: 3.9,
      animations: clips(TRIBAL, 'Punch'),
      attackHitAt: 0.35,
      tint: { grid: GRID, team: [[3, 13]], profession: [[2, 13]] },
      skins: ['#792b1d', '#5a4a6a', '#6a5a48'],
      weapons: [{ weapon: 'skullStaff', bone: 'Middle1.R' }],
    },
    // The Wyvern: the younger Quaternius dragon (the cave's wild one is the Evolved model),
    // smaller, in dark ash and slate skins, with a fast flying walk and a head-first dive.
    wyvern: {
      model: DRAGON,
      hiddenMeshes: [],
      scale: 0.62,
      height: 3.2,
      animations: {
        idle: { file: DRAGON, clip: 'Flying_Idle' },
        walk: { file: DRAGON, clip: 'Fast_Flying' },
        attack: { file: DRAGON, clip: 'Headbutt' },
        ready: { file: DRAGON, clip: 'Flying_Idle' },
        death: { file: DRAGON, clip: 'Death' },
      },
      attackHitAt: 0.27,
      tint: { grid: GRID, team: [[4, 24]], profession: [[2, 24]] },
      skins: ['#5a4a3c', '#4a525c', '#6b3a2c', '#7a7468'],
      weapons: [],
    },
  } satisfies Record<
    'peon' | 'peonWorker' | 'grunt' | 'axethrower' | 'brute' | 'warchief' | 'shaman' | 'wyvern',
    SoldierModel
  >,
} as const;
