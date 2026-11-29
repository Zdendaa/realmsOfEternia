import type { GameState, SimEvent } from '@roe/sim';

/**
 * Where the presentation hears what happened in the game, tick by tick: each tick's
 * events as the local player may know them (already through the fog). Not state, so
 * nothing re-renders; sound subscribes. In multiplayer the server's filtered events
 * will be published here in the same way.
 */
export type SimEventListener = (
  events: readonly SimEvent[],
  /** The tick the events happened on. */
  tick: number,
  /** The state after that tick (a listener still filters it by the fog). */
  state: GameState,
) => void;

const listeners = new Set<SimEventListener>();

export function subscribeSimEvents(listener: SimEventListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Called once for every tick, with or without events. */
export function publishSimEvents(
  events: readonly SimEvent[],
  tick: number,
  state: GameState,
): void {
  for (const listener of listeners) listener(events, tick, state);
}
