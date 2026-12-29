/**
 * The server's side of a running lockstep match: orders commands into ticks, watches that
 * everyone keeps up, and that everyone computes the same game. No clock and no network
 * of its own, so it is tested without either.
 */
import type { PlayerId } from '@roe/shared';
import { parseCommand, type IssuedCommand } from '../commands/types.js';
import { HASH_EVERY, MAX_LAG_TICKS, type TickMessage } from './messages.js';

/** More commands than a person gives in one tick (100 ms): the rest are dropped. */
const MAX_COMMANDS_PER_TICK = 50;

export function createRelay(players: readonly PlayerId[]) {
  let n = 0;
  let queue: IssuedCommand[] = [];
  /** Ticks that carried commands, to send again after a short drop. */
  const log = new Map<number, readonly IssuedCommand[]>();
  const reached = new Map<PlayerId, number>(players.map((player) => [player, 0]));
  const hashes = new Map<number, Map<PlayerId, string>>();
  /** The hash everyone agreed on at each checkpoint, to hold a replay against. */
  const agreed = new Map<number, string>();
  /** Who is running the match again from the start: no tick until they have. */
  const rejoining = new Set<PlayerId>();
  const tickAt = (at: number): TickMessage => ({ n: at, commands: log.get(at) ?? [] });
  /** Compares a checkpoint once everyone still playing has reported it: true if they differ. */
  const differs = (at: number): boolean => {
    const seen = hashes.get(at);
    if (!seen || seen.size < reached.size) return false;
    hashes.delete(at);
    const [first, ...others] = new Set(seen.values());
    if (others.length === 0 && first !== undefined) agreed.set(at, first);
    return others.length > 0;
  };

  return {
    /** The number of the last tick handed out. */
    get tickNumber() {
      return n;
    },
    /** Queues what `player` sent; false for anything that isn't a command. */
    command(player: PlayerId, input: unknown): boolean {
      const command = parseCommand(input);
      if (!command || !reached.has(player)) return false;
      if (queue.filter((c) => c.issuer === player).length >= MAX_COMMANDS_PER_TICK) return false;
      queue.push({ issuer: player, command });
      return true;
    },
    /** The next tick, with everything queued since the last one. */
    tick(): TickMessage {
      n += 1;
      if (queue.length > 0) log.set(n, queue);
      queue = [];
      return tickAt(n);
    },
    /** The player furthest behind, if further than allowed: no tick until they catch up. */
    behind(): PlayerId | null {
      for (const [player, at] of reached) if (n - at > MAX_LAG_TICKS) return player;
      return null;
    },
    /**
     * A client's report: the tick it has run and, every `HASH_EVERY` ticks, its state's
     * hash. Returns the tick at which the clients' hashes differ, once all are in.
     */
    progress(player: PlayerId, at: number, hash?: string): number | null {
      const before = reached.get(player);
      if (before === undefined || !Number.isInteger(at) || at > n) return null;
      reached.set(player, Math.max(before, at));
      if (at === n) rejoining.delete(player);
      if (typeof hash !== 'string' || at % HASH_EVERY !== 0) return null;
      const known = agreed.get(at);
      if (known !== undefined) return known === hash ? null : at;
      const seen = hashes.get(at) ?? new Map<PlayerId, string>();
      seen.set(player, hash);
      hashes.set(at, seen);
      return differs(at) ? at : null;
    },
    /**
     * `player` has left for good: they surrender in the next tick, and nobody waits for
     * them or compares their game any more. Returns the tick at which the others' hashes
     * differ, if a checkpoint was only waiting for this player.
     */
    leave(player: PlayerId): number | null {
      if (!reached.delete(player)) return null;
      rejoining.delete(player);
      // Whatever they ordered just before still counts; the surrender comes after it.
      queue.push({ issuer: player, command: { type: 'surrender' } });
      let desync: number | null = null;
      for (const [at, seen] of hashes) {
        seen.delete(player);
        if (differs(at)) desync ??= at;
      }
      return desync;
    },
    /**
     * `player`'s page was loaded again and has nothing: everything it needs to run the
     * match up to now. Ticks should wait (`rejoining`) until it reports having got there.
     * Null for who isn't playing.
     */
    rejoin(player: PlayerId): { upTo: number; commands: TickMessage[] } | null {
      if (!reached.has(player)) return null;
      reached.set(player, 0);
      if (n > 0) rejoining.add(player);
      return { upTo: n, commands: [...log.keys()].map(tickAt) };
    },
    /** The last tick `player` has reported running. */
    reached: (player: PlayerId): number => reached.get(player) ?? 0,
    /** Who is still replaying, if anyone. */
    rejoining(): PlayerId | null {
      const [player] = rejoining;
      return player ?? null;
    },
    /** Every tick after `after`, again. */
    since(after: number): TickMessage[] {
      const from = Number.isInteger(after) ? Math.max(0, after) : n;
      return Array.from({ length: Math.max(0, n - from) }, (_, i) => tickAt(from + 1 + i));
    },
  };
}

export type Relay = ReturnType<typeof createRelay>;
