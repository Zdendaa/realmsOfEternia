import { PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT, skirmishMapById } from '@roe/game-data';
import { createWorld, type SimWorld } from '@roe/sim';

/**
 * The map a room is created for, by the id the client asks for (`{ mapId }` in the room's
 * options): a skirmish map (`SKIRMISH_MAPS`), or the prototype map when none is named.
 * Null for an unknown id. Map data never comes from the client, only the id.
 */
export function roomMapOf(options: unknown) {
  const mapId =
    typeof options === 'object' && options !== null && 'mapId' in options
      ? (options as { mapId: unknown }).mapId
      : undefined;
  if (mapId === undefined || mapId === PROTOTYPE_MAP.id) {
    return { map: PROTOTYPE_MAP, settlement: PROTOTYPE_SETTLEMENT };
  }
  if (typeof mapId !== 'string') return null;
  const skirmish = skirmishMapById(mapId);
  return skirmish ? { map: skirmish.map, settlement: skirmish.settlement } : null;
}

/** The worlds are static and deterministic: every room on one map shares its world. */
const worlds = new Map<string, SimWorld>();

/** The world of the map a room's options name; throws for an unknown map. */
export function roomWorld(options: unknown): SimWorld {
  const content = roomMapOf(options);
  if (!content) throw new Error('unknown map');
  const { map, settlement } = content;
  let world = worlds.get(map.id);
  if (!world) {
    world = createWorld(map, settlement);
    worlds.set(map.id, world);
  }
  return world;
}
