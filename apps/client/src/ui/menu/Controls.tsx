import { DEFAULT_FACTION, type FactionId } from '@roe/game-data';
import { factionWords } from '../../state/factionWords';
import { useCompact } from '../../state/layout';

/** Stands for the line that names the faction's villagers. */
const IDLE_SERF = 'Select the next idle serf';

const CONTROLS: readonly [key: string, action: string][] = [
  ['Left click', 'Select unit / building'],
  ['Left drag', 'Box select (Shift adds)'],
  ['Right click', 'Move / attack / work'],
  ['Double click', 'Select all of that kind on screen'],
  ['T, then click (or right click)', 'Set a training building\u2019s rally point'],
  ['F, then click', 'Attack-move'],
  ['X', 'Stop'],
  ['. (period)', IDLE_SERF],
  ['R', 'Turn the building being placed'],
  ['Delete', 'Cancel / demolish own building'],
  ['Q / E / R', 'Hero abilities'],
  ['Alt (hold)', 'All health bars'],
  ['M', 'Mute sound'],
  ['Esc', 'Cancel / clear selection / menu'],
  ['Middle drag / Alt + left drag', 'Rotate camera'],
  ['W A S D / arrows / Edge', 'Pan camera'],
  ['Mouse wheel', 'Zoom'],
  ['Minimap: left / right', 'Move camera / send units'],
];

const TOUCH_CONTROLS: typeof CONTROLS = [
  ['Drag', 'Move the view'],
  ['Pinch / twist', 'Zoom / turn the view'],
  ['Tap', 'Select, or order the selected units'],
  ['Double tap', 'Select all of that kind on screen'],
  ['Hold, then drag (or Box)', 'Box select'],
  ['Building', 'Drag the ghost or tap a spot, then Place'],
  ['Set rally point, then tap', 'Where new units go'],
  ['Ability', 'Drag to aim, lift to cast'],
  ['Hold a picture', 'What it is and costs'],
  ['Minimap: tap / hold', 'Move the view / send units'],
];

/** What the mouse and the keys do; on a phone, what the fingers do. */
export function Controls({ faction = DEFAULT_FACTION }: { faction?: FactionId }) {
  const compact = useCompact();
  const { serf } = factionWords(faction);
  return (
    <dl className="controls-list">
      {(compact ? TOUCH_CONTROLS : CONTROLS).map(([key, action]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{action === IDLE_SERF ? `Select the next idle ${serf}` : action}</dd>
        </div>
      ))}
    </dl>
  );
}
