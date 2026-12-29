/**
 * A client's side of a running lockstep match: keeps the ticks the server sent, in order,
 * until the game runs them.
 */
import type { TickMessage } from './messages.js';

/** Every tick from 1 to `upTo`, from the ones that carried commands (`Replay`). */
export function replayTicks(upTo: number, commands: readonly TickMessage[]): TickMessage[] {
  const at = new Map(commands.map((tick) => [tick.n, tick.commands]));
  return Array.from({ length: upTo }, (_, i) => ({ n: i + 1, commands: at.get(i + 1) ?? [] }));
}

export function createTickQueue() {
  const waiting: TickMessage[] = [];
  let received = 0;
  return {
    /** The last tick received without a gap. */
    get received() {
      return received;
    },
    get size() {
      return waiting.length;
    },
    /**
     * Takes a tick from the server. False when ticks are missing before it (the caller
     * asks for them again); one already had is ignored.
     */
    push(message: TickMessage): boolean {
      if (message.n <= received) return true;
      if (message.n !== received + 1) return false;
      received = message.n;
      waiting.push(message);
      return true;
    },
    /** Ticks up to `tick` are run elsewhere (a replay): the next one expected follows it. */
    resume(tick: number) {
      waiting.length = 0;
      received = tick;
    },
    /** The next tick to run, or null while the server hasn't sent it. */
    take(): TickMessage | null {
      return waiting.shift() ?? null;
    },
  };
}

export type TickQueue = ReturnType<typeof createTickQueue>;
