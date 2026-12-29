import {
  DEMOLITION_RULES,
  isDemolishable,
  RESOURCE_IDS,
  type ResourceAmounts,
} from '@roe/game-data';
import { demolitionRefund, type BuildingInstance } from '@roe/sim';
import { demolishNow, requestDemolish } from '../input/buildingOrders';
import { useCompact } from '../state/layout';
import { useSelectionStore } from '../state/selectionStore';
import { CostList } from './CostList';

/** A refund is never "too expensive": no amount shows red. */
const UNLIMITED = Object.fromEntries(RESOURCE_IDS.map((id) => [id, Infinity])) as ResourceAmounts;

const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * Tearing down the selected own building (also the Delete key): a construction site is
 * cancelled at once, a finished building asks first. Shows what comes back.
 */
export function DemolishAction({ building }: { building: BuildingInstance }) {
  const asked = useSelectionStore((s) => s.demolishAsked === building.id);
  const askDemolish = useSelectionStore((s) => s.askDemolish);
  const compact = useCompact();
  if (!isDemolishable(building.type)) return null;

  const site = building.status === 'construction';
  const refund = demolitionRefund(building);
  const share = percent(site ? DEMOLITION_RULES.siteRefund : DEMOLITION_RULES.buildingRefund);
  const hint = `${share} of its cost back${site ? '' : '; anything queued here is refunded in full'}`;

  if (asked) {
    return (
      <div className="demolish" role="group" aria-label="Confirm demolition">
        <p className="selection-issue">
          Demolish this building?{!compact && ' (Delete again to confirm)'}
        </p>
        <div className="selection-action-row">
          <button
            type="button"
            className="selection-action is-danger"
            onClick={() => demolishNow(building.id)}
          >
            Demolish
          </button>
          <button type="button" className="selection-action" onClick={() => askDemolish(null)}>
            Keep
          </button>
          <CostList cost={refund} stock={UNLIMITED} />
        </div>
      </div>
    );
  }
  return (
    <div className="selection-action-row demolish" title={hint}>
      <button
        type="button"
        className="selection-action"
        onClick={() => requestDemolish(building.id)}
      >
        {site ? 'Cancel construction' : 'Demolish'}
      </button>
      <CostList cost={refund} stock={UNLIMITED} />
    </div>
  );
}
