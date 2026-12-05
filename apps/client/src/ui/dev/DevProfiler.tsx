import { useProfilerStore, type ProfilerSwitch } from '../../state/profilerStore';
import { useSettingsStore } from '../../state/settingsStore';

const SWITCHES: readonly [ProfilerSwitch, string][] = [
  ['silhouettes', 'Silhouettes + stencil'],
  ['grass', 'Grass'],
  ['flowers', 'Flowers'],
  ['water', 'Water'],
  ['highDpi', 'High-DPI (pixel ratio 2)'],
];

/**
 * Development: switches rendering features off one at a time to see what each costs on
 * this GPU. Read the cost on the `?perf=1` frame counter.
 */
export function DevProfiler() {
  const switches = useProfilerStore();
  const shadows = useSettingsStore((s) => s.shadows);
  const toggleSetting = useSettingsStore((s) => s.toggle);
  return (
    <fieldset className="dev-profiler">
      <legend>Profile (add &amp;perf=1 for the counter)</legend>
      <label className="dev-reveal">
        <input type="checkbox" checked={shadows} onChange={() => toggleSetting('shadows')} />
        Shadows
      </label>
      {SWITCHES.map(([name, label]) => (
        <label key={name} className="dev-reveal">
          <input type="checkbox" checked={switches[name]} onChange={() => switches.toggle(name)} />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
