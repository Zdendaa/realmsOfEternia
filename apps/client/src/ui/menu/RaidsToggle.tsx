import { skirmishMapById } from '@roe/game-data';
import { hasNeutralRaids } from '@roe/sim';

interface Props {
  mapId: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}

/** The optional game mode of a match's setup; greyed out on a map without raids. */
export function RaidsToggle({ mapId, checked, disabled = false, onChange }: Props) {
  const map = skirmishMapById(mapId)?.map;
  const available = map !== undefined && hasNeutralRaids(map);
  return (
    <p className="setup-muted">
      <label>
        <input
          type="checkbox"
          checked={available && checked}
          disabled={disabled || !available}
          onChange={(event) => onChange(event.target.checked)}
        />{' '}
        <strong>Neutral raids:</strong>{' '}
        {available ? 'skeleton waves march on every village from minute 12.' : 'this map has none.'}
      </label>
    </p>
  );
}
