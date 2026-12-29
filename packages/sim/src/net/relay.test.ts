import { describe, expect, it } from 'vitest';
import { createTickQueue, replayTicks } from './lockstep.js';
import { HASH_EVERY, MAX_LAG_TICKS } from './messages.js';
import { createRelay } from './relay.js';

const move = { type: 'moveUnits', unitIds: [1], x: 1, z: 2 };

describe('the tick relay', () => {
  it('hands out commands in arrival order, with the issuer it was given', () => {
    const relay = createRelay(['p1', 'p2']);
    expect(relay.command('p2', move)).toBe(true);
    expect(relay.command('p1', { ...move, issuer: 'p2' })).toBe(true);
    expect(relay.command('p1', { type: 'nonsense' })).toBe(false);
    expect(relay.command('p3', move)).toBe(false);
    const first = relay.tick();
    expect(first.n).toBe(1);
    expect(first.commands.map((c) => c.issuer)).toEqual(['p2', 'p1']);
    expect(relay.tick()).toEqual({ n: 2, commands: [] });
  });

  it('sends the ticks after a short drop again', () => {
    const relay = createRelay(['p1']);
    relay.command('p1', move);
    const sent = [relay.tick(), relay.tick(), relay.tick()];
    expect(relay.since(0)).toEqual(sent);
    expect(relay.since(2)).toEqual(sent.slice(2));
  });

  it('names whoever falls too far behind', () => {
    const relay = createRelay(['p1', 'p2']);
    for (let i = 0; i <= MAX_LAG_TICKS; i++) relay.tick();
    relay.progress('p1', relay.tickNumber);
    expect(relay.behind()).toBe('p2');
    relay.progress('p2', relay.tickNumber - 1);
    expect(relay.behind()).toBeNull();
  });

  it('finds the tick at which the games differ', () => {
    const relay = createRelay(['p1', 'p2']);
    for (let i = 0; i < HASH_EVERY * 2; i++) relay.tick();
    expect(relay.progress('p1', HASH_EVERY, 'a')).toBeNull();
    expect(relay.progress('p2', HASH_EVERY, 'a')).toBeNull();
    expect(relay.progress('p1', HASH_EVERY * 2, 'a')).toBeNull();
    expect(relay.progress('p2', HASH_EVERY * 2, 'b')).toBe(HASH_EVERY * 2);
  });

  it('surrenders for a player who left, and stops waiting for them', () => {
    const relay = createRelay(['p1', 'p2', 'p3']);
    for (let i = 0; i < HASH_EVERY; i++) relay.tick();
    relay.progress('p1', HASH_EVERY, 'a');
    relay.progress('p2', HASH_EVERY, 'a');
    relay.command('p3', move);
    expect(relay.leave('p3')).toBeNull();
    expect(relay.tick().commands).toEqual([
      { issuer: 'p3', command: move },
      { issuer: 'p3', command: { type: 'surrender' } },
    ]);
    for (let i = 0; i < MAX_LAG_TICKS; i++) relay.tick();
    relay.progress('p1', relay.tickNumber);
    relay.progress('p2', relay.tickNumber);
    expect(relay.behind()).toBeNull();
    expect(relay.command('p3', move)).toBe(false);
    expect(relay.leave('p3')).toBeNull();
    expect(relay.tick().commands).toEqual([]);
  });

  it('compares a checkpoint that only waited for the player who left', () => {
    const relay = createRelay(['p1', 'p2', 'p3']);
    for (let i = 0; i < HASH_EVERY; i++) relay.tick();
    relay.progress('p1', HASH_EVERY, 'a');
    relay.progress('p2', HASH_EVERY, 'b');
    expect(relay.leave('p3')).toBe(HASH_EVERY);
  });

  it('hands a reloaded page the whole match and waits until it has run it', () => {
    const relay = createRelay(['p1', 'p2']);
    relay.tick();
    relay.command('p1', move);
    relay.tick();
    for (let i = 2; i < HASH_EVERY; i++) relay.tick();
    relay.progress('p1', HASH_EVERY, 'a');
    relay.progress('p2', HASH_EVERY, 'a');
    relay.command('p1', move);
    const replay = relay.rejoin('p2');
    expect(replay).toEqual({
      upTo: HASH_EVERY,
      commands: [{ n: 2, commands: [{ issuer: 'p1', command: move }] }],
    });
    expect(replayTicks(replay?.upTo ?? 0, replay?.commands ?? [])).toEqual(relay.since(0));
    expect(relay.rejoining()).toBe('p2');
    relay.progress('p2', 10);
    expect(relay.rejoining()).toBe('p2');
    // Held against what was agreed before the reload.
    expect(relay.progress('p2', HASH_EVERY, 'a')).toBeNull();
    expect(relay.progress('p2', HASH_EVERY, 'b')).toBe(HASH_EVERY);
    expect(relay.rejoining()).toBeNull();
    // What was ordered meanwhile goes into the next tick.
    expect(relay.tick().commands).toHaveLength(1);
    expect(relay.rejoin('p3')).toBeNull();
  });

  it('refuses reports about ticks that have not happened', () => {
    const relay = createRelay(['p1', 'p2']);
    expect(relay.progress('p1', 1000, 'a')).toBeNull();
    expect(relay.behind()).toBeNull();
  });
});

describe('the tick queue', () => {
  it('keeps ticks in order, ignores repeats and reports a gap', () => {
    const queue = createTickQueue();
    expect(queue.push({ n: 1, commands: [] })).toBe(true);
    expect(queue.push({ n: 1, commands: [] })).toBe(true);
    expect(queue.push({ n: 3, commands: [] })).toBe(false);
    expect(queue.push({ n: 2, commands: [] })).toBe(true);
    expect([queue.take()?.n, queue.take()?.n, queue.take()]).toEqual([1, 2, null]);
    expect(queue.received).toBe(2);
  });
});
