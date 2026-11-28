import { SIMULATION_TICK_RATE, type TriggerDefinition } from '@roe/shared';
import { triggersOf, triggerTick } from '@roe/sim';
import { useGameStore } from '../state/gameStore';

/** How long the banner stays once a trigger has fired (seconds). */
const BANNER_SECONDS = 8;
/** The countdown shows during the last minute before a trigger fires. */
const COUNTDOWN_SECONDS = 60;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/**
 * What the mission announces about its triggers (the skeleton wave): a countdown during
 * the last minute before the next one fires, then a banner. Selects only whole seconds
 * and the fired triggers, so it re-renders at most once per second.
 */
export function MissionAlert() {
  const map = useGameStore((s) => s.world.map);
  const fired = useGameStore((s) => s.state.mission.fired);
  const second = useGameStore((s) => Math.floor(s.state.tick / SIMULATION_TICK_RATE));

  let latest: { at: number; text: string } | null = null;
  let next: TriggerDefinition | null = null;
  for (const trigger of triggersOf(map)) {
    if (!trigger.announce) continue;
    const at = fired[trigger.id];
    if (at === undefined) {
      if (!next || triggerTick(trigger) < triggerTick(next)) next = trigger;
    } else if (!latest || at > latest.at) {
      latest = { at, text: trigger.announce.fired };
    }
  }

  if (latest && second - latest.at / SIMULATION_TICK_RATE < BANNER_SECONDS) {
    return (
      <div className="hud-panel mission-alert is-fired" role="alert">
        {latest.text}
      </div>
    );
  }
  if (!next?.announce) return null;
  const left = triggerTick(next) / SIMULATION_TICK_RATE - second;
  if (left > COUNTDOWN_SECONDS || left < 0) return null;
  return (
    <div className="hud-panel mission-alert">
      {next.announce.countdown} {clock(left)}
    </div>
  );
}
