import {
  BUILDINGS,
  buildingOfRole,
  UNITS,
  unitOfRole,
  type BuildingId,
  type FactionId,
  type UnitKind,
} from '@roe/game-data';

/** What a faction calls its villagers and its homes, for the sentences of the interface. */
export function factionWords(faction: FactionId) {
  const serf = UNITS[unitOfRole(faction, 'serf') as UnitKind].name.toLowerCase();
  const home = BUILDINGS[buildingOfRole(faction, 'housing') as BuildingId].name;
  // "House" reads as a common word, "Burrow" as the building's name.
  const house = faction === 'human' ? home.toLowerCase() : home;
  return {
    serf,
    serfs: `${serf}s`,
    Serfs: `${serf.charAt(0).toUpperCase()}${serf.slice(1)}s`,
    house,
    houses: `${house}s`,
  };
}
