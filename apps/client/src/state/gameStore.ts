import type { HeightField } from '@roe/shared';
import {
  createMatch,
  createSimContext,
  eventsFor,
  matchFingerprint,
  restoreVisions,
  saveGame,
  stepGame,
  validateCommand,
  type Command,
  type CommandCheck,
  type GameState,
  type IssuedCommand,
  type SimContext,
  type SimWorld,
} from '@roe/sim';
import { create } from 'zustand';
import { answerOrder } from '../audio/answers';
import { commandCue } from '../audio/commandCues';
import { playSound } from '../audio/engine';
import { exposeForBench } from '../dev/benchHandle';
import { netGame, useNetStore } from '../net/session';
import { frameIsStale } from '../render/simulation/simClock';
import { LOCAL_PLAYER, MATCH, NETWORKED, SAVED, VIEWERS } from './matchConfig';
import { isPaused } from './pause';
import { publishSimEvents } from './simEvents';

export { LOCAL_PLAYER };

/**
 * Simulation state on the client. Commands are validated immediately (for UI feedback)
 * and queued; `advance` applies them at the start of the next tick. In a network match
 * they are sent to the server instead, and `advance` runs the tick the server sends back,
 * with everyone's commands in it (lockstep).
 *
 * The store changes once per tick (10 Hz). Subscribers should select narrowly:
 * `state.buildings` and `heights` keep their references unless buildings change.
 * Per-frame rendering reads the store with `getState()` inside `useFrame`.
 */
interface GameStore {
  world: SimWorld;
  /** Derived caches (flattened terrain, nav grid), kept in sync with `state`. */
  ctx: SimContext;
  state: GameState;
  /** The state one tick earlier; rendering interpolates from it to `state`. */
  previous: GameState;
  /** Terrain flattened under every building in `state`. Replaced when buildings change. */
  heights: HeightField;
  /** Validates and queues a command for the next tick. */
  dispatch: (command: Command) => CommandCheck;
  /**
   * Runs one simulation tick with the queued commands; in a network match the server's
   * next tick, and nothing when it hasn't arrived.
   */
  advance: () => void;
}

const { world, state: freshState } = createMatch(MATCH.map, MATCH.settlement, MATCH.setup);
const initialState = SAVED?.state ?? freshState;
// Both machines must have built the same match before the first tick.
if (NETWORKED) netGame.loaded(matchFingerprint({ world, state: initialState }));
// Dev builds accept dev-only commands (the spawn panel); production and network matches
// never do.
const ctx = createSimContext(world, initialState, {
  dev: import.meta.env.DEV && !NETWORKED,
  visions: VIEWERS,
});
if (SAVED) restoreVisions(ctx, SAVED);
let queue: IssuedCommand[] = [...(SAVED?.commands ?? [])];

/**
 * A network match that is over, or stopped by a pause or a broken connection (also this
 * page's own: what it sent meanwhile would arrive late). A short wait for the slower
 * machine isn't that: orders given then go into the next tick.
 */
function heldStill() {
  const { hold, ended, connected, replay } = useNetStore.getState();
  if (!connected || replay !== null || ended !== null) return true;
  return hold?.kind === 'paused' || hold?.kind === 'dropped' || hold?.kind === 'rejoining';
}

export const useGameStore = create<GameStore>()((set, get) => ({
  world,
  ctx,
  state: initialState,
  previous: initialState,
  heights: ctx.heights,
  dispatch: (command) => {
    // A paused game takes no orders: they would only show once it goes on.
    if (isPaused() || (NETWORKED && heldStill())) {
      playSound('uiError');
      return { ok: false, issues: [] };
    }
    const check = validateCommand(ctx, get().state, LOCAL_PLAYER, command);
    if (check.ok) {
      if (NETWORKED) netGame.command(command);
      else queue.push({ issuer: LOCAL_PLAYER, command });
    }
    // Only the local player's commands come through here (computer players' don't).
    const cue = commandCue(command, check);
    if (cue) playSound(cue);
    if (check.ok) answerOrder(command, get().state, LOCAL_PLAYER);
    return check;
  },
  advance: () => {
    let commands: readonly IssuedCommand[] = queue;
    if (NETWORKED) {
      const tick = netGame.take();
      if (!tick) return;
      commands = tick.commands;
    } else queue = [];
    const previous = get().state;
    const { state, events } = stepGame(ctx, previous, commands);
    set({ previous, state, heights: ctx.heights });
    if (NETWORKED) netGame.ran(state.tick, state);
    // Only what the local player may know leaves the store, as a server would send it.
    const vision = ctx.visions.get(LOCAL_PLAYER);
    if (vision) publishSimEvents(eventsFor(state, vision, events), previous.tick, state);
  },
}));

exposeForBench('store', useGameStore);

/** Longest the replay of a rejoined match runs before the page may draw. */
const REPLAY_SLICE_MS = 40;

/**
 * A rejoined match: runs every tick so far, without sounds or events, and shows the
 * result at once. Yields through a message channel, which a hidden tab doesn't slow.
 */
function runReplay() {
  const ticks = netGame.replayTicks();
  let state = initialState;
  let previous = state;
  let next = 0;
  const channel = new MessageChannel();
  const slice = () => {
    // The server ended the match meanwhile (the games differ).
    if (useNetStore.getState().ended) return channel.port1.close();
    const end = performance.now() + REPLAY_SLICE_MS;
    for (let tick = ticks[next]; tick && performance.now() < end; tick = ticks[++next]) {
      previous = state;
      state = stepGame(ctx, state, tick.commands).state;
      netGame.replayed(state.tick, state);
    }
    if (next < ticks.length) {
      netGame.replayProgress(next);
      return channel.port2.postMessage(null);
    }
    channel.port1.close();
    useGameStore.setState({ state, previous, heights: ctx.heights });
    netGame.caughtUp(state.tick);
  };
  channel.port1.onmessage = slice;
  channel.port2.postMessage(null);
}

if (NETWORKED && useNetStore.getState().replay) runReplay();

// A hidden tab draws no frames: run the server's ticks as they arrive, or the friend
// would be kept waiting.
if (NETWORKED) {
  netGame.onTick(() => {
    if (!frameIsStale()) return;
    while (netGame.waiting > 0) useGameStore.getState().advance();
  });
}

/** The match as it is now, to be saved. */
export const currentSave = () =>
  saveGame(ctx, MATCH, MATCH.setup, useGameStore.getState().state, queue);
