import { SHRINE_RULES } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';
import { CAPTURE_TICKS } from '@roe/sim';
import { useGameStore } from '../../state/gameStore';
import { playerLabel } from './playerLabel';

/**
 * "holder|filler|percent" of a shrine: re-renders only when someone else holds or fills
 * it, or the bar moves by a whole percent.
 */
function useShrine(buildingId: number) {
  return useGameStore((s) => {
    const shrine = s.state.shrines[buildingId];
    if (!shrine) return null;
    const percent = Math.floor((100 * shrine.progress) / CAPTURE_TICKS);
    return `${shrine.owner ?? ''}|${shrine.claimant ?? ''}|${percent}`;
  });
}

const holderText = (owner: PlayerId | null) =>
  owner === null ? 'Held by no one' : `Held by ${playerLabel(owner)}`;

/** Who holds the Shrine, how far someone is in taking it, and what it gives. */
export function ShrinePanel({ buildingId }: { buildingId: number }) {
  const shrine = useShrine(buildingId);
  if (shrine === null) return null;
  const [owner = '', claimant = '', percent = '0'] = shrine.split('|');
  const holder = owner || null;
  const filler = holder ?? (claimant || null);
  const moving = filler !== null && Number(percent) < 100 && Number(percent) > 0;
  return (
    <div className="shrine-panel">
      <p className="shrine-holder">
        <strong>{holderText(holder)}</strong>
      </p>
      {moving && (
        <p className="shrine-progress">
          {holder
            ? `${playerLabel(holder)}: ${percent}% held`
            : `${playerLabel(filler)} taking it: ${percent}%`}
          <span className="hero-bar">
            <span style={{ width: `${percent}%` }} />
          </span>
        </p>
      )}
      <ul className="shrine-gifts">
        <li>
          +{SHRINE_RULES.gold} gold every {SHRINE_RULES.goldSeconds} s
        </li>
        <li>
          Heals the holder’s units within {SHRINE_RULES.auraRadius} by {SHRINE_RULES.healPerSecond}{' '}
          a second
        </li>
        <li>
          The holder’s heroes there gain {SHRINE_RULES.experiencePerSecond} experience a second
        </li>
      </ul>
      <p className="selection-meta">
        Take it with soldiers or heroes standing at it alone for {SHRINE_RULES.captureSeconds} s;
        anyone else there, monsters too, holds it still.
      </p>
    </div>
  );
}
