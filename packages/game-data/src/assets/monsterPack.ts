import type { SoldierModel } from './characterPack.js';

/**
 * Quaternius "Ultimate Monsters" (CC0): the orcs and the dragon, packed to GLB with
 * `scripts/gltf-to-glb.mjs` (files in apps/client/public/assets/models/characters/monsters/,
 * licence next to them). A second rig beside the KayKit `CHARACTER_PACK`: 43 bones with
 * capitalised names ('UpperArm.R', 'Foot.L'; the dragon has 13 or 46), the clips live in
 * each model file itself (no shared animation library), and every model has its own
 * proportions. Same renderer as the soldiers (`SoldierModel`); file names are relative to
 * `CHARACTER_PACK.dir`.
 *
 * What the pack has and hasn't: orc clips Idle, Walk, Run, Weapon (a swing), Punch,
 * HitReact, Death; dragon clips Flying_Idle, Fast_Flying, Headbutt, Punch, HitReact,
 * Death. There is no ground walk for the dragon (it flaps in place while it moves) and no
 * sleep clip (C.5/C.6 slow the idle down or hold a pose). The style is rounder and
 * cuter than KayKit's, so the monsters are scaled and given their own colors by the
 * atlas, never tinted by team.
 */

/**
 * The Quaternius atlas is a palette of 32 px swatches in a 1024 px image: 32 × 32 cells. A
 * model uses a handful (found by measuring its UVs: `assets-incoming` scripts in the C.8a
 * notes); the cells named in `tint.team` take the owner's color of a player's unit and keep
 * their own colors for a monster (`bakedSkinMaterial`, the role texture).
 */
const ATLAS_GRID = [32, 32] as const;

/** The Orc's mohawk and belt; the Skull orc's mohawk and belt (palette cells [column, row]). */
const ORC_TEAM = [
  [8, 12],
  [4, 12],
] as const;
const SKULL_TEAM = [
  [5, 12],
  [4, 12],
] as const;

/** An orc's height (model units, arms down): ~3.2, so 0.55 puts it at a Knight's 1.7. */
const ORC_SCALE = 0.55;

const orcClips = (attack: 'Weapon' | 'Punch') =>
  ({
    idle: { file: 'monsters/Orc.glb', clip: 'Idle' },
    walk: { file: 'monsters/Orc.glb', clip: 'Walk' },
    attack: { file: 'monsters/Orc.glb', clip: attack },
    // Between attacks the orc stands as it idles.
    ready: { file: 'monsters/Orc.glb', clip: 'Idle' },
    death: { file: 'monsters/Orc.glb', clip: 'Death' },
  }) as const;

/** The Skull orc is a second mesh on the same skeleton: same clip names, its own file. */
const skullClips = {
  idle: { file: 'monsters/Orc_Skull.glb', clip: 'Idle' },
  walk: { file: 'monsters/Orc_Skull.glb', clip: 'Walk' },
  attack: { file: 'monsters/Orc_Skull.glb', clip: 'Weapon' },
  ready: { file: 'monsters/Orc_Skull.glb', clip: 'Idle' },
  death: { file: 'monsters/Orc_Skull.glb', clip: 'Death' },
} as const;

export const MONSTER_PACK = {
  /** Neutral monsters; none of them takes the owner's color. */
  monsters: {
    // The green orc with its spiked club (the club is a second mesh, `Orc_Weapon`).
    orcGrunt: {
      model: 'monsters/Orc.glb',
      hiddenMeshes: [],
      scale: ORC_SCALE,
      height: 3.2,
      animations: orcClips('Weapon'),
      // The swing's arm speed peaks at 0.33–0.37 s of its 0.87 s.
      attackHitAt: 0.36,
      tint: { grid: ATLAS_GRID, team: ORC_TEAM },
      weapons: [],
    },
    // The same orc without the club: it throws rocks with the Punch clip, released at the
    // fastest part of the arm (0.37 s).
    orcThrower: {
      model: 'monsters/Orc.glb',
      hiddenMeshes: ['Orc_Weapon'],
      scale: ORC_SCALE * 0.92,
      height: 3.2,
      animations: orcClips('Punch'),
      attackHitAt: 0.37,
      tint: { grid: ATLAS_GRID, team: ORC_TEAM },
      weapons: [],
    },
    // The skull-masked orc, bigger, with its club.
    orcBrute: {
      model: 'monsters/Orc_Skull.glb',
      hiddenMeshes: [],
      scale: ORC_SCALE * 1.35,
      height: 3.25,
      animations: skullClips,
      attackHitAt: 0.36,
      tint: { grid: ATLAS_GRID, team: SKULL_TEAM },
      weapons: [],
    },
    // The evolved dragon (wingspan ~5.5 model units). It stands on the ground: its
    // lowest point is 0.3 above its feet. Flying_Idle and Fast_Flying are its idle and walk.
    dragon: {
      model: 'monsters/Dragon_Evolved.glb',
      hiddenMeshes: [],
      scale: 0.9,
      height: 3.2,
      animations: {
        idle: { file: 'monsters/Dragon_Evolved.glb', clip: 'Flying_Idle' },
        walk: { file: 'monsters/Dragon_Evolved.glb', clip: 'Fast_Flying' },
        attack: { file: 'monsters/Dragon_Evolved.glb', clip: 'Headbutt' },
        ready: { file: 'monsters/Dragon_Evolved.glb', clip: 'Flying_Idle' },
        death: { file: 'monsters/Dragon_Evolved.glb', clip: 'Death' },
      },
      attackHitAt: 0.27,
      tint: { grid: ATLAS_GRID, team: [] },
      weapons: [],
      sleep: { pose: 'death', at: 0.66 },
    },
  } satisfies Record<'orcGrunt' | 'orcThrower' | 'orcBrute' | 'dragon', SoldierModel>,
} as const;
