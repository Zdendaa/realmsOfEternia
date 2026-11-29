import type { SimEvent } from '@roe/sim';

/**
 * Where the presentation hears what happened in the game: each tick's events as the
 * local player may know them (already through the fog). Not state, so nothing
 * re-renders; sound subscribes from S.3 on. In multiplayer the server's filtered events
 * will be published here in the same way.
 */
export type SimEventListener = (events: readonly SimEvent[], tick: number) => void;

const listeners = new Set<SimEventListener>();

export function subscribeSimEvents(listener: SimEventListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** `tick` is the tick the events happened on. */
export function publishSimEvents(events: readonly SimEvent[], tick: number): void {
  if (events.length === 0) return;
  for (const listener of listeners) listener(events, tick);
}
