import type { MatchSetup } from '@roe/sim';
import { MATCH, NETWORKED } from './matchConfig';
import { useMenuStore } from './menuStore';

/** Only a match with a single human can stop: nobody else is kept waiting. */
export const canPause = (setup: MatchSetup) =>
  setup.seats.filter((seat) => seat.controller.kind === 'human').length === 1;

// A match on the server is paused there, for everyone (`netGame.setPaused`).
const PAUSABLE = !NETWORKED && canPause(MATCH.setup);

const pausedOn = (page: unknown) => PAUSABLE && page !== null;

/** Whether the game stands still: the menu is open in a match that can stop. */
export const isPaused = () => pausedOn(useMenuStore.getState().page);
export const usePaused = () => useMenuStore((s) => pausedOn(s.page));

/** Tells `listener` whenever the game stops or goes on. Returns how to stop. */
export const subscribePaused = (listener: (paused: boolean) => void) =>
  useMenuStore.subscribe((now, before) => {
    const paused = pausedOn(now.page);
    if (paused !== pausedOn(before.page)) listener(paused);
  });
