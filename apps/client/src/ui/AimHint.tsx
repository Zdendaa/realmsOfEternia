import { abilityOf } from '@roe/game-data';
import { useInputStore } from '../state/inputStore';
import { useCommandModeStore } from '../state/commandModeStore';

/** What to do while an ability waits for its target, and why a spot won't work. */
export function AimHint() {
  const aim = useCommandModeStore((s) => s.aim);
  const problem = useCommandModeStore((s) => s.feedback?.problem ?? null);
  const touch = useInputStore((s) => s.touch);
  if (!aim) return null;
  const verb = touch ? 'drag to' : 'click';
  const ability = abilityOf(aim.ability);
  return (
    <div className="hud-panel aim-hint" role="status">
      <strong>{ability.name}</strong>
      {ability.target === 'building'
        ? ` · ${verb} an enemy building or wall`
        : ` · ${verb} a spot`}{' '}
      · {touch ? 'lift on ✕ Cancel to stop' : 'right click or Esc cancels'}
      {problem && <span className="aim-problem">{problem}</span>}
    </div>
  );
}
