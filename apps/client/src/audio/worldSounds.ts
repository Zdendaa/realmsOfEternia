import { WORK_FRAME_RATE } from '@roe/game-data';
import { SIMULATION_TICK_MS, type PlayerId } from '@roe/shared';
import { areAllies, isVisible, populationOf, type GameState, type SimEvent } from '@roe/sim';
import { cameraRig } from '../render/camera/cameraRig';
import { cameraEar } from '../render/camera/cameraFocus';
import { simClock } from '../render/simulation/simClock';
import { useGameStore } from '../state/gameStore';
import { useSettingsStore } from '../state/settingsStore';
import { subscribeSimEvents } from '../state/simEvents';
import { alertsFor, createAlertMemory, housingAlert, insideView } from './alerts';
import { playSound } from './engine';
import { cueForEvent } from './eventCues';
import { ticksToPlay } from './mix/pace';
import { planTick, type Wanted } from './mix/plan';
import { workStrokes } from './workStrokes';

const TICK_SECONDS = SIMULATION_TICK_MS / 1000;
/**
 * The picture is drawn between the previous tick and the current one, so it shows a
 * blow up to one tick after the simulation struck it: events wait as long.
 */
const EVENT_DELAY = TICK_SECONDS;

interface Batch {
  events: readonly SimEvent[];
  state: GameState;
}

/** Plays what `player` is told of, its alerts and the work in sight. Returns how to stop. */
export function startWorldSounds(player: PlayerId): () => void {
  let waiting: Batch[] = [];
  let stopped = false;
  /**
   * How far the animation clock is ahead of the ticks, in animation frames. At normal
   * speed it stays put; it is followed only when it really moves, so that successive
   * ticks cover the clock without gaps or overlaps.
   */
  let clockAhead = 0;

  /** The strokes of the tick that ended in `state`, timed to the animations. */
  const strokesOf = (state: GameState): Wanted[] => {
    const { ctx, world } = useGameStore.getState();
    const vision = ctx.visions.get(player);
    const boundary = simClock.time - simClock.alpha * TICK_SECONDS;
    const ahead = (boundary - state.tick * TICK_SECONDS) * WORK_FRAME_RATE;
    if (Math.abs(ahead - clockAhead) > 1) clockAhead = Math.round(ahead);
    const startFrame = state.tick * TICK_SECONDS * WORK_FRAME_RATE;
    const scene = {
      units: state.units,
      buildings: state.buildings,
      decorations: world.decorations,
      perceives: (unit: GameState['units'][number]) =>
        areAllies(state.teams, player, unit.ownerId) ||
        (vision !== undefined && isVisible(vision, unit.x, unit.z)),
    };
    // The animations aren't a tick behind: only the time already gone is taken off.
    const gone = simClock.alpha * TICK_SECONDS;
    return workStrokes(scene, Math.round(startFrame) + clockAhead).map((w) => ({
      ...w,
      delay: Math.max(0, (w.delay ?? 0) - gone),
    }));
  };

  const alertMemory = createAlertMemory();
  /** Alerts are heard wherever one looks, at any speed: no tick of theirs is skipped. */
  const raiseAlerts = ({ events, state }: Batch) => {
    const view = cameraRig.current?.viewCorners() ?? [];
    const now = performance.now();
    const alerts = alertsFor(
      events,
      {
        player,
        teams: state.teams,
        kindOf: (id) => state.units.find((u) => u.id === id)?.type,
        onScreen: (at) => insideView(view, at),
        over: state.outcome[player] !== undefined,
      },
      now,
      alertMemory,
    );
    const housing = housingAlert(populationOf(state, player), now, alertMemory);
    for (const sound of alerts) playSound(sound);
    if (housing && !state.outcome[player]) playSound(housing);
  };

  const flush = () => {
    const batches = waiting;
    waiting = [];
    if (stopped) return;
    batches.forEach(raiseAlerts);
    const speed = import.meta.env.DEV ? useSettingsStore.getState().gameSpeed : 1;
    for (const { events, state } of ticksToPlay(batches, speed)) {
      const wanted: Wanted[] = strokesOf(state);
      for (const event of events) {
        const cue = cueForEvent(event, player);
        if (cue) wanted.push(cue);
      }
      for (const { sound, gain, pan, place, delay = EVENT_DELAY } of planTick(wanted, cameraEar)) {
        playSound(sound, { gain, pan, delay, ...(place === undefined ? {} : { place }) });
      }
    }
  };

  const unsubscribe = subscribeSimEvents((events, _tick, state) => {
    // All ticks of one frame run before the microtask, so they are judged together.
    if (waiting.push({ events, state }) === 1) queueMicrotask(flush);
  });
  return () => {
    stopped = true;
    unsubscribe();
  };
}
