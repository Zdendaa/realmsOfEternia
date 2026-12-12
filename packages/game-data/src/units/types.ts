import type { ResourceCost } from '../resources/definitions.js';
import type { TechId } from '../research/technologies.js';
import type { CombatStats, Material } from './combat.js';

export interface UnitDefinition {
  id: string;
  name: string;
  description: string;
  material: Material;
  /**
   * How far the unit sees (world units, center of its cell to cell centers): what it
   * reveals in the fog of war for its owner.
   */
  sight: number;
  /** Walking speed in world units per second. */
  speed: number;
  /** Collision radius used by separation, in world units. */
  radius: number;
  /**
   * Paid from the stock when the unit is recruited (workers arrive with their building
   * and cost nothing).
   */
  cost: ResourceCost;
  /** Hard upper limit of this unit type per player; housing usually limits first. */
  maxPerPlayer: number;
  /** The technology that unlocks it; absent: available from the start. */
  requires?: TechId;
  /**
   * A flier: it moves in a straight line over walls, water and buildings, ground units
   * can't hit it with melee or ground-only attacks, and it keeps out of caves. Height is
   * cosmetic (client): the simulation stays two-dimensional.
   */
  flying?: true;
  /** The player can select it and give it orders (workers run on their own). */
  controllable: boolean;
  /** Health, armor and (for fighting units) the attack. */
  combat: CombatStats;
  /** Seconds a training building needs for one (soldiers); absent for villagers. */
  trainTime?: number;
  /** Experience a hero earns for killing one. */
  experience: number;
  /** Paid to the player who kills one (monsters). */
  bounty?: ResourceCost;
}
