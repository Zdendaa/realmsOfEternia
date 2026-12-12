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

export const ORC_PACK = {
  units: {
    // A hunched green Monkroose, big-eared: a worker with a sack and a hammer.
    peon: {
      model: MONKROOSE,
      hiddenMeshes: [],
      scale: 0.46,
      height: 2.98,
      animations: clips(MONKROOSE, 'Punch', 'Punch'),
      attackHitAt: 0.37,
      tint: { grid: GRID, team: [[4, 9]], profession: [[2, 9]] },
      skin: '#9aa050',
      weapons: [
        { weapon: 'sack', bone: 'Torso' },
        { weapon: 'hammer', bone: 'Middle1.R' },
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
      skin: '#9aa050',
      weapons: [{ weapon: 'hammer', bone: 'Middle1.R' }],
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
      },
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
      skin: '#b08a5a',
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
      skin: '#7d6a50',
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
      },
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
      tint: { grid: GRID, team: [[3, 13]] },
      weapons: [{ weapon: 'skullStaff', bone: 'Middle1.R' }],
    },
  } satisfies Record<
    'peon' | 'peonWorker' | 'grunt' | 'axethrower' | 'brute' | 'warchief' | 'shaman',
    SoldierModel
  >,
} as const;
