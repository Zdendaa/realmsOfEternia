import type { SoldierModel } from './characterPack.js';

/**
 * The Orcs' units (Phase C.8c): the same Quaternius models and rig as the neutral monsters
 * (`MONSTER_PACK`), dressed as a people. A player's orc shows its color on its mohawk and
 * belt (`tint.team`: palette cells found by measuring each model's UVs). The Peon has no
 * carrying or tool animations: it swings its fist where a serf would swing a tool, and its
 * loads are not drawn. Files are relative to `CHARACTER_PACK.dir`.
 */

const GRID = [32, 32] as const;
/** The Orc's mohawk and belt, the Skull orc's mohawk and belt, the Tribal's skirt. */
const ORC_TEAM = [
  [8, 12],
  [4, 12],
] as const;
const SKULL_TEAM = [
  [5, 12],
  [4, 12],
] as const;
const TRIBAL_TEAM = [[3, 13]] as const;

const clips = (file: string, attack: 'Weapon' | 'Punch') =>
  ({
    idle: { file, clip: 'Idle' },
    walk: { file, clip: 'Walk' },
    attack: { file, clip: attack },
    ready: { file, clip: 'Idle' },
    death: { file, clip: 'Death' },
  }) as const;

const ORC = 'monsters/Orc.glb';
const SKULL = 'monsters/Orc_Skull.glb';
const TRIBAL = 'monsters/Tribal.glb';

export const ORC_PACK = {
  units: {
    // A small orc without its club.
    peon: {
      model: ORC,
      hiddenMeshes: ['Orc_Weapon'],
      scale: 0.42,
      height: 3.2,
      animations: { ...clips(ORC, 'Punch'), work: { file: ORC, clip: 'Punch' } },
      attackHitAt: 0.37,
      tint: { grid: GRID, team: ORC_TEAM },
      weapons: [],
    },
    peonWorker: {
      model: ORC,
      hiddenMeshes: ['Orc_Weapon'],
      scale: 0.42,
      height: 3.2,
      animations: { ...clips(ORC, 'Punch'), work: { file: ORC, clip: 'Punch' } },
      attackHitAt: 0.37,
      tint: { grid: GRID, team: ORC_TEAM },
      weapons: [],
    },
    grunt: {
      model: ORC,
      hiddenMeshes: [],
      scale: 0.55,
      height: 3.2,
      animations: clips(ORC, 'Weapon'),
      attackHitAt: 0.36,
      tint: { grid: GRID, team: ORC_TEAM },
      weapons: [],
    },
    axethrower: {
      model: ORC,
      hiddenMeshes: ['Orc_Weapon'],
      scale: 0.5,
      height: 3.2,
      animations: clips(ORC, 'Punch'),
      attackHitAt: 0.37,
      tint: { grid: GRID, team: ORC_TEAM },
      weapons: [],
    },
    brute: {
      model: SKULL,
      hiddenMeshes: [],
      scale: 0.74,
      height: 3.25,
      animations: clips(SKULL, 'Weapon'),
      attackHitAt: 0.36,
      tint: { grid: GRID, team: SKULL_TEAM },
      weapons: [],
    },
    // The Warchief: a Skull orc a good deal bigger than a Brute.
    warchief: {
      model: SKULL,
      hiddenMeshes: [],
      scale: 0.92,
      height: 3.25,
      animations: clips(SKULL, 'Weapon'),
      attackHitAt: 0.36,
      tint: { grid: GRID, team: SKULL_TEAM },
      weapons: [],
    },
    // The Shaman: the tiki-masked Tribal.
    shaman: {
      model: TRIBAL,
      hiddenMeshes: [],
      scale: 0.5,
      height: 3.9,
      animations: clips(TRIBAL, 'Punch'),
      attackHitAt: 0.35,
      tint: { grid: GRID, team: TRIBAL_TEAM },
      weapons: [],
    },
  } satisfies Record<
    'peon' | 'peonWorker' | 'grunt' | 'axethrower' | 'brute' | 'warchief' | 'shaman',
    SoldierModel
  >,
} as const;
