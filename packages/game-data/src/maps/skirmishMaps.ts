import type { MapDefinition } from '@roe/shared';
import { SKIRMISH_SETTLEMENT, type SettlementLayout } from './prototypeSettlement.js';
import { SHRINE_ISLES_MAP } from './shrineIsles.js';
import { SKIRMISH_MAP } from './skirmish.js';
import { THE_DEEP_MAP } from './theDeep.js';

/** A map skirmishes can be played on, with the village every start gets. */
export interface SkirmishMapEntry {
  map: MapDefinition;
  settlement: SettlementLayout;
  /** One line for the map picker. */
  description: string;
}

/**
 * Every skirmish map, in the order the menu offers them. A match names its map by id
 * only: client and server look it up here, so map data is never sent.
 */
export const SKIRMISH_MAPS: readonly SkirmishMapEntry[] = [
  {
    map: SKIRMISH_MAP,
    settlement: SKIRMISH_SETTLEMENT,
    description: 'Open hills, a start in each corner, the Shrine of Eternia in the middle.',
  },
  {
    map: SHRINE_ISLES_MAP,
    settlement: SKIRMISH_SETTLEMENT,
    description: 'Each start on its own land; the only way across leads through the Shrine.',
  },
  {
    map: THE_DEEP_MAP,
    settlement: SKIRMISH_SETTLEMENT,
    description: 'Two or three starts around a mountain with a cave in it.',
  },
];

/** The skirmish map with this id, or null for an unknown one. */
export const skirmishMapById = (id: string): SkirmishMapEntry | null =>
  SKIRMISH_MAPS.find((entry) => entry.map.id === id) ?? null;
