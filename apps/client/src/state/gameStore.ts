import type { HeightField } from '@roe/shared';
import {
  createMatch,
  createSimContext,
  eventsFor,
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
import { LOCAL_PLAYER, MATCH, SAVED } from './matchConfig';
import { isPaused } from './pause';
import { publishSimEvents } from './simEvents';

export { LOCAL_PLAYER };

/**
 * Simulation state on the client. Commands are validated immediately (for UI feedback)
 * and queued; `advance` applies them at the start of the next tick, exactly like the
 * server does. Later `dispatch` will also send the command to the server.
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
  /** Runs one simulation tick with the queued commands. */
  advance: () => void;
}

const { world, state: freshState } = createMatch(MATCH.map, MATCH.settlement, MATCH.setup);
const initialState = SAVED?.state ?? freshState;
// Dev builds accept dev-only commands (the spawn panel); production and the server never do.
const ctx = createSimContext(world, initialState, {
  dev: import.meta.env.DEV,
  // The fog of war shows what the local player sees.
  visions: [LOCAL_PLAYER],
});
if (SAVED) restoreVisions(ctx, SAVED);
let queue: IssuedCommand[] = [...(SAVED?.commands ?? [])];

export const useGameStore = create<GameStore>()((set, get) => ({
  world,
  ctx,
  state: initialState,
  previous: initialState,
  heights: ctx.heights,
  dispatch: (command) => {
    // A paused game takes no orders: they would only show once it goes on.
    if (isPaused()) {
      playSound('uiError');
      return { ok: false, issues: [] };
    }
    const check = validateCommand(ctx, get().state, LOCAL_PLAYER, command);
    if (check.ok) queue.push({ issuer: LOCAL_PLAYER, command });
    // Only the local player's commands come through here (computer players' don't).
    const cue = commandCue(command, check);
    if (cue) playSound(cue);
    if (check.ok) answerOrder(command, get().state.units, LOCAL_PLAYER);
    return check;
  },
  advance: () => {
    const commands = queue;
    queue = [];
    const previous = get().state;
    const { state, events } = stepGame(ctx, previous, commands);
    set({ previous, state, heights: ctx.heights });
    // Only what the local player may know leaves the store, as a server would send it.
    const vision = ctx.visions.get(LOCAL_PLAYER);
    if (vision) publishSimEvents(eventsFor(state, vision, events), previous.tick, state);
  },
}));

exposeForBench('store', useGameStore);

/** The match as it is now, to be saved. */
export const currentSave = () =>
  saveGame(ctx, MATCH, MATCH.setup, useGameStore.getState().state, queue);
