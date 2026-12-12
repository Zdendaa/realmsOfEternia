import type { MissionDefinition } from './mission.js';

export type DecorationKind = 'tree' | 'rock';

export interface DecorationRule {
  kind: DecorationKind;
  count: number;
  minScale: number;
  maxScale: number;
  /**
   * `scatter`: uniform over the playable area.
   * `forest`: playable area, clustered by the map's forest mask.
   * `border`: dense forest on the non-playable border ring.
   */
  placement: 'scatter' | 'forest' | 'border';
  /** Minimum distance between two decorations of this rule, in world units. */
  minSpacing: number;
}

/**
 * A hand-placed cluster of trees or rocks around (x, z), so that a map can give every
 * start the same wood and stone. The scattered rules keep out of it (and `minSpacing`
 * beyond), so its spot is a clearing; it is placed after them, by the same blocking rules
 * (buildings, paths, deposits, water), so a spot that is blocked gets fewer.
 */
export interface GroveDefinition {
  kind: DecorationKind;
  x: number;
  z: number;
  radius: number;
  count: number;
  minScale: number;
  maxScale: number;
  minSpacing: number;
}

export interface TerrainSettings {
  /** Maximum hill height above the lowlands, in world units. */
  hillHeight: number;
  /** Approximate horizontal size of the largest hills, in world units. */
  hillScale: number;
}

/** The size of the square, flat, tree-free plateau at every start slot. */
export interface SettlementArea {
  /** Half the side length of the flat square (20 → 40×40 units). */
  halfSize: number;
  /** Width of the band where the flat area blends into the hills. */
  blend: number;
}

export interface ForestSettings {
  /** Approximate size of a forest patch, in world units. */
  scale: number;
  /** Mask value (0–1) above which forest starts; higher means fewer, smaller forests. */
  threshold: number;
  /** Chance for a lone tree outside forests (0–1). */
  strayChance: number;
}

/**
 * Non-playable ring around the playable area: mountains rising into the fog.
 * The terrain keeps going beyond it, so the world never visibly ends.
 */
export interface BorderSettings {
  /** Width of the ring, in world units. Border forest is placed only within it. */
  width: number;
  /** Peak height of the border mountains, in world units. */
  mountainHeight: number;
}

/** A hand-authored lake. Its water level is derived from the surrounding terrain. */
export interface LakeDefinition {
  x: number;
  z: number;
  /** Average shoreline radius, in world units. */
  radius: number;
  /** Depth below the water surface at the center. */
  depth: number;
  /** Shoreline wobble, 0 = perfect circle, ~0.25 = natural. */
  irregularity: number;
}

/** Ore found in a deposit. */
export type DepositKind = 'gold' | 'iron';

/**
 * A hand-authored ore deposit: mines of its kind must be built on it (their center within
 * `radius`). Trees and rocks keep clear of it.
 */
export interface DepositDefinition {
  kind: DepositKind;
  x: number;
  z: number;
  radius: number;
  /**
   * Ore in the deposit. Unused while deposits are infinite (Phase 5b); kept in the data so
   * they can become finite later.
   */
  amount: number;
}

/**
 * Neutral monsters guarding a spot from the start of the match. Unit kinds are game-data
 * ids (checked when the match starts); the guards stand around (x, z) and return there
 * after a fight.
 */
export interface CampDefinition {
  x: number;
  z: number;
  units: readonly { unit: string; count: number }[];
  /**
   * The guards stand evenly around a square of this half-size around (x, z) instead of in
   * a block on it: a camp around a landmark (the Shrine of Eternia).
   */
  ring?: number;
}

/**
 * A building the map itself places, owned by no one (the Shrine of Eternia): a game-data
 * building id (checked when the world is made), its center and its rotation.
 */
export interface LandmarkDefinition {
  building: string;
  x: number;
  z: number;
  rotation: number;
  /** Trees and rocks within this distance of its center are cleared (open ground around it). */
  clearing?: number;
}

/**
 * Water around the map's middle, with one level everywhere: a dry hub at the center ringed
 * by a moat, four bays along the axes out to the map edge, and a dry neck along each
 * diagonal across the moat. Each quadrant is cut off from its neighbours by the bays, so
 * the only land route between two of them runs over their necks and the hub.
 */
export interface SeaDefinition {
  /** Water surface height; below the lowest natural ground, so all land stays dry. */
  level: number;
  /** Depth of the bed below the surface in open water. */
  depth: number;
  /** Radius of the dry hub at the center. */
  hubRadius: number;
  /** Outer radius of the moat around the hub. */
  moatOuter: number;
  /** Half the width of each bay (water strip along an axis). */
  bayHalfWidth: number;
  /** Half the width of each neck (dry causeway along a diagonal). */
  neckHalfWidth: number;
  /** How far (±, world units) the noise moves the shoreline. */
  shoreNoise: number;
}

export interface WaterSettings {
  lakes: readonly LakeDefinition[];
  sea?: SeaDefinition;
}

/** One way into a cave: a ramp in this direction from the cave's center, `width` wide. */
export interface CaveEntranceDefinition {
  /** Direction from the center (any length; it is normalised). */
  dx: number;
  dz: number;
  /** Width of the ramp's floor between its walls, in world units. */
  width: number;
}

/**
 * A cave: a basin dug into a mountain massif. Around (x, z) the ground is raised into a
 * mountain whose flanks are too steep to walk; inside it lies a flat floor, `radius` wide
 * and `floor` high, walled in by cliffs. Walking in is possible only through the
 * entrances, ramps that climb from the floor to the open ground outside the mountain.
 * It is ground like any other (one layer, the same nav grid, fog and combat), so
 * nothing outside the terrain, the build rules and the picture needs to know about it.
 */
export interface CaveDefinition {
  x: number;
  z: number;
  /** Radius of the flat floor. */
  radius: number;
  /** Height of the floor (below the open ground around the mountain). */
  floor: number;
  /** How far the massif rises above the natural ground. */
  rise: number;
  /** Width of the massif's flat top beyond the floor's rim, before its flank begins. */
  plateau: number;
  /** Width of the massif's flank, where it falls back to the open ground. */
  flank: number;
  /** Width of the cliff between the floor and the massif above it. */
  wallBand: number;
  /** How far an entrance's ramp runs from the floor's rim out to the open ground. */
  rampLength: number;
  /** How much the floor undulates (± world units): still level enough to build on. */
  roughness: number;
  entrances: readonly CaveEntranceDefinition[];
  /**
   * Where the dragon sleeps (on the floor). Absent: the cave has no dragon, and the match
   * has no cave state (noise, dragon) at all.
   */
  lair?: { x: number; z: number };
}

/** A hero a player starts the match with. */
export interface StartingHeroDefinition {
  /** A game-data hero id; unknown ones are skipped, like camps' unknown units. */
  hero: string;
  /** In the starting settlement's own coordinates (before its slot turns it). */
  x: number;
  z: number;
}

/** Quarter turns around the vertical axis (90° steps, the sense of three.js `rotation.y`). */
export type QuarterTurns = 0 | 1 | 2 | 3;

/**
 * One player's start position: the starting settlement is built around (x, z), turned by
 * `quarterTurns`, on its own flat plateau.
 */
export interface StartSlotDefinition {
  x: number;
  z: number;
  quarterTurns: QuarterTurns;
  /** Heroes of the player in this slot: each map or mission can give others, or none. */
  heroes?: readonly StartingHeroDefinition[];
  /** Technology ids the player in this slot starts with already researched. */
  research?: readonly string[];
}

export interface MapDefinition {
  /** Start positions, by slot number. Absent: one slot at the center, without heroes. */
  startSlots?: readonly StartSlotDefinition[];
  id: string;
  name: string;
  /** Width and depth of the square playable area, in world units. Centered at the origin. */
  size: number;
  /** Seed for all procedural generation on this map. */
  seed: number;
  terrain: TerrainSettings;
  settlement: SettlementArea;
  forest: ForestSettings;
  border: BorderSettings;
  /** Lakes. Water is never buildable and never gets decorations. */
  water?: WaterSettings;
  /** Ore deposits (gold, iron). */
  deposits?: readonly DepositDefinition[];
  /**
   * Levels the ground around every deposit, so a mine fits on it however hilly the spot.
   */
  levelDeposits?: boolean;
  /** A cave in a mountain (see `CaveDefinition`). Absent on maps without one. */
  cave?: CaveDefinition;
  /** Monster camps (skeletons). */
  camps?: readonly CampDefinition[];
  /** Buildings the map places, owned by no one (see `LandmarkDefinition`). */
  landmarks?: readonly LandmarkDefinition[];
  /** Scripted events and the map's objectives. */
  mission?: MissionDefinition;
  decorations: readonly DecorationRule[];
  groves?: readonly GroveDefinition[];
}

export interface Decoration {
  /** Stable id: the index in the deterministic placement order of its map. */
  id: number;
  kind: DecorationKind;
  x: number;
  /** Ground height at (x, z). */
  y: number;
  z: number;
  /** Rotation around the vertical axis, in radians. */
  rotation: number;
  scale: number;
}
