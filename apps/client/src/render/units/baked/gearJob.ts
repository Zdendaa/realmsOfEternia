import { isWorkerKind, type GearJob } from '@roe/game-data';
import type { RenderedUnit } from '../renderedUnits';

/** What a building's worker holds, whatever it is doing: its trade, never a hammer. */
function tradeOf(unit: RenderedUnit): GearJob {
  switch (unit.profession) {
    case 'woodcutter':
      return 'chop';
    case 'stonecutter':
    case 'miner':
      return 'mine';
    default:
      return 'sack';
  }
}

/**
 * The job an Orc shows. A worker: its trade, or the sack while it carries goods around. A peon: what
 * it works at now (build, chop, mine), else the sack for its goods, else a hammer in hand.
 */
export function gearJobOf(unit: RenderedUnit): GearJob {
  if (isWorkerKind(unit.type)) {
    // At work it holds its tool, also while the load is still in hand.
    return unit.carrying && unit.activity !== 'working' ? 'sack' : tradeOf(unit);
  }
  if (unit.activity === 'working') {
    switch (unit.work) {
      case 'build':
        return 'build';
      case 'chop':
        return 'chop';
      case 'mine':
        return 'mine';
      default:
        return 'sack';
    }
  }
  return unit.carrying ? 'sack' : 'build';
}
