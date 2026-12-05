import { PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT, SKIRMISH_MAPS } from '@roe/game-data';
import type { MatchContent } from '@roe/sim';

export const PROTOTYPE: MatchContent = { map: PROTOTYPE_MAP, settlement: PROTOTYPE_SETTLEMENT };

/** Everything a match can be played on (and a save can belong to). */
export const CONTENTS: readonly MatchContent[] = [
  PROTOTYPE,
  ...SKIRMISH_MAPS.map(({ map, settlement }) => ({ map, settlement })),
];
