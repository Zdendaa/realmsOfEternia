import type { BuildingId, HeroId, Material, TechId, UnitKind, Weapon } from '@roe/game-data';
import type { DecorationKind, EntityId, PlayerId } from '@roe/shared';
import type { AbilityId } from '@roe/game-data';
import type { Outcome } from '../rules/outcome.js';

/** What dealt a hit: a weapon, a fire still burning, or a hero's ability. */
export type HitSource = Weapon | 'burn' | 'ability';

interface At {
  x: number;
  z: number;
}

interface BuildingAt extends At {
  buildingId: EntityId;
  buildingType: BuildingId;
  ownerId: PlayerId | null;
}

interface HeroAt extends At {
  unitId: EntityId;
  hero: HeroId;
  ownerId: PlayerId;
}

/**
 * Something that happened on one tick, for whoever presents the game (sound, alerts,
 * effects). Output only: events are never part of `GameState` and no rule reads them.
 * What one player may receive is decided by `eventsFor` (fog of war).
 */
export type SimEvent =
  /** Damage landing on a living unit or a standing building; one per hit and target. */
  | (At & {
      kind: 'hit';
      targetId: EntityId;
      target: 'unit' | 'building';
      targetOwner: PlayerId | null;
      attackerOwner: PlayerId | null;
      source: HitSource;
      material: Material;
    })
  /** A shot leaving a unit or a tower (where it leaves from, never where it goes). */
  | (At & { kind: 'shot'; attackerId: EntityId; attackerOwner: PlayerId | null; weapon: Weapon })
  /** A bursting shot (a catapult's rock, a fire tower's) coming down, hit or not. */
  | (At & { kind: 'impact'; attackerOwner: PlayerId | null; weapon: Weapon })
  | (At & {
      kind: 'death';
      unitId: EntityId;
      unitType: UnitKind;
      ownerId: PlayerId | null;
      killerOwner: PlayerId | null;
      material: Material;
    })
  /** An ability taking effect, at the centre of its area. */
  | (At & { kind: 'cast'; casterId: EntityId; ownerId: PlayerId; ability: AbilityId })
  | (BuildingAt & { kind: 'siteStarted' })
  | (BuildingAt & { kind: 'built' })
  /** A tower finishing its upgrade (`buildingType`: what it became). */
  | (BuildingAt & { kind: 'upgraded' })
  | (BuildingAt & { kind: 'destroyed'; material: Material })
  /** A unit leaving its training building. */
  | (At & { kind: 'trained'; unitId: EntityId; unitType: UnitKind; ownerId: PlayerId })
  | { kind: 'researched'; tech: TechId; ownerId: PlayerId }
  | (HeroAt & { kind: 'levelUp'; level: number })
  | (HeroAt & { kind: 'heroFell' })
  | (HeroAt & { kind: 'heroRevived' })
  /** A tree felled or a rock used up. */
  | (At & { kind: 'nodeDepleted'; nodeId: number; node: DecorationKind })
  /** A shrine changing hands (announced to everyone): its new holder, or null when lost. */
  | (BuildingAt & { kind: 'shrineTaken'; previous: PlayerId | null })
  /** A mission's monsters setting out (announced to everyone). */
  | { kind: 'wave'; triggerId: string }
  /** The cave's noise reaching the tremble level (announced to everyone: the noise is public). */
  | { kind: 'caveTremble' }
  /**
   * The dragon waking, at its lair (announced to everyone). `target`: whom it hunts; only
   * its own side and their allies learn it (`eventsFor` blanks it for everyone else).
   */
  | (At & { kind: 'dragonWakes'; target: PlayerId | null })
  /** The dragon back in its lair, asleep, the noise spent (announced to everyone). */
  | { kind: 'dragonSleeps' }
  /** The dragon dead (announced to everyone), and the owner of the killing blow. */
  | { kind: 'dragonSlain'; by: PlayerId | null }
  /** The game being decided for one player. */
  | { kind: 'decided'; ownerId: PlayerId; result: Outcome['result'] };

export type SimEventKind = SimEvent['kind'];
