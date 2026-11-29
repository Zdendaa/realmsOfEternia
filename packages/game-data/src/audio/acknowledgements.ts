import type { UnitKind } from '../units/definitions.js';
import type { SoundId } from './sounds.js';

/**
 * What answers when a unit is selected or ordered; `null`: it can't be. In a mixed
 * group one answers: the first of these kinds present, in `ACKNOWLEDGEMENT_ORDER`.
 */
export const UNIT_ACKNOWLEDGEMENTS: Readonly<Record<UnitKind, SoundId | null>> = {
  serf: 'ackSerf',
  worker: null,
  swordsman: 'ackSoldier',
  spearman: 'ackSoldier',
  archer: 'ackArcher',
  ram: 'ackSiege',
  catapult: 'ackSiege',
  commander: 'ackCommander',
  archmage: 'ackArchmage',
  pathfinder: 'ackPathfinder',
  skeletonMinion: null,
  skeletonWarrior: null,
  skeletonArcher: null,
};

/** Heroes speak before soldiers, soldiers before engines, and serfs last. */
export const ACKNOWLEDGEMENT_ORDER: readonly SoundId[] = [
  'ackCommander',
  'ackArchmage',
  'ackPathfinder',
  'ackSoldier',
  'ackArcher',
  'ackSiege',
  'ackSerf',
];
