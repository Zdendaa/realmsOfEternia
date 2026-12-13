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

/** What the mouse and the keys do. */
export function Controls() {
  return (
    <dl className="controls-list">
      {CONTROLS.map(([key, action]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  );
}
