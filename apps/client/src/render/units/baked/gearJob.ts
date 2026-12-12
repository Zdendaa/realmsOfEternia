import type { GearJob } from '@roe/game-data';
import type { RenderedUnit } from '../renderedUnits';

/**
 * The job an Orc worker shows: what it works at now (build, chop, mine; sowing and reaping
 * with the sack), else what its goods or its building say, else a hammer in hand.
 */
export function gearJobOf(unit: RenderedUnit): GearJob {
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
  if (unit.carrying) return 'sack';
  switch (unit.profession) {
    case 'woodcutter':
      return 'chop';
    case 'stonecutter':
    case 'miner':
      return 'mine';
    case 'farmer':
    case 'boarkeeper':
    case 'miller':
    case 'baker':
      return 'sack';
    default:
      return 'build';
  }
}
