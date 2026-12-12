import type { EntityId, PlayerId, Vec2 } from '@roe/shared';
import { areAllies } from '../combat/hostility.js';
import type { SimEvent } from '../events/types.js';
import type { BuildingInstance, GameState } from '../state/gameState.js';
import { buildingSeen, isVisible, type Vision } from './vision.js';

/**
 * The events of a tick that `vision.player` may learn of, by the same rules as `viewOf`:
 * what happens to their own and their allies' things always, everything else only where
 * they can see right now. The multiplayer server sends these next to each view, so a
 * modified client can't hear what it can't see. `state` and `vision` are those after
 * the tick.
 */
export function eventsFor(
  state: GameState,
  vision: Vision,
  events: readonly SimEvent[],
): SimEvent[] {
  if (events.length === 0) return [];
  const player = vision.player;
  const allied = (owner: PlayerId | null) => areAllies(state.teams, player, owner);
  const sees = (at: Vec2) => isVisible(vision, at.x, at.z);
  let buildings: Map<EntityId, Omit<BuildingInstance, 'status'>> | null = null;
  /** A building is in sight when any of its footprint is, standing or just fallen. */
  const seesBuilding = (id: EntityId) => {
    buildings ??= new Map([...state.ruins, ...state.buildings].map((b) => [b.id, b] as const));
    const building = buildings.get(id);
    return building !== undefined && buildingSeen(vision, building as BuildingInstance);
  };

  const heard = events.filter((event) => {
    switch (event.kind) {
      // The target's side decides, never the attacker's: a splash shot of one's own
      // must not tell what it hit in the fog.
      case 'hit':
        return (
          allied(event.targetOwner) ||
          (event.target === 'unit' ? sees(event) : seesBuilding(event.targetId))
        );
      case 'shot':
      case 'impact':
        return allied(event.attackerOwner) || sees(event);
      case 'siteStarted':
      case 'built':
      case 'upgraded':
      case 'destroyed':
        return allied(event.ownerId) || seesBuilding(event.buildingId);
      case 'death':
      case 'cast':
      case 'levelUp':
      case 'heroFell':
      case 'heroRevived':
        return allied(event.ownerId) || sees(event);
      case 'nodeDepleted':
        return sees(event);
      // One's own business only (views carry only one's own training and research).
      case 'trained':
      case 'researched':
      case 'decided':
        return event.ownerId === player;
      // Waves and shrines changing hands are announced to everyone.
      case 'wave':
      case 'shrineTaken':
      case 'caveTremble':
      case 'dragonWakes':
      case 'dragonSleeps':
      case 'dragonSlain':
        return true;
    }
  });
  // Whom the dragon hunts is only for that side and its allies.
  return heard.map((event) =>
    event.kind === 'dragonWakes' && event.target !== null && !allied(event.target)
      ? { ...event, target: null }
      : event,
  );
}
