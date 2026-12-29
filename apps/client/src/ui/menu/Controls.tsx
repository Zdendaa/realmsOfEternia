import { useCompact } from '../../state/layout';

const CONTROLS: readonly [key: string, action: string][] = [
  ['Left click', 'Select unit / building'],
  ['Left drag', 'Box select (Shift adds)'],
  ['Right click', 'Move / attack / work'],
  ['F, then click', 'Attack-move'],
  ['X', 'Stop'],
  ['. (period)', 'Select the next idle serf'],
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
  ['Ability', 'Drag to aim, lift to cast'],
  ['Hold a picture', 'What it is and costs'],
  ['Minimap: tap / hold', 'Move the view / send units'],
];

/** What the mouse and the keys do; on a phone, what the fingers do. */
export function Controls() {
  const compact = useCompact();
  return (
    <dl className="controls-list">
      {(compact ? TOUCH_CONTROLS : CONTROLS).map(([key, action]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  );
}
