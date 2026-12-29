import type { CommandIntent } from '../cursorKind';

export interface Tap {
  /** An own unit is under the finger. */
  ownUnit: boolean;
  /** An own building is under the finger. */
  ownBuilding: boolean;
  /** Own units are selected. */
  units: boolean;
  /** The Add/remove button is on (touch's Shift). */
  adding: boolean;
  /** What a right click here would order. */
  intent: CommandIntent['kind'];
}

/**
 * A tap has to do the work of both mouse buttons: it selects what is own, and orders the
 * selected units everywhere else. An own building is selected, unless the selected serfs
 * have work at it (build, repair).
 */
export function tapAction(tap: Tap): 'select' | 'command' {
  if (tap.adding || !tap.units || tap.ownUnit) return 'select';
  if (tap.ownBuilding && (tap.intent === 'move' || tap.intent === 'gather')) return 'select';
  return 'command';
}
