import { describe, expect, it } from 'vitest';
import {
  applyLobbyAction,
  cleanName,
  createLobby,
  joinLobby,
  leaveLobby,
  lobbyNames,
  lobbySummary,
  MAX_NAME_LENGTH,
  readyUp,
  rematchLobby,
  lobbySetup,
  parseLobbyAction,
  type LobbyAction,
  type LobbyState,
} from './lobby.js';

const apply = (lobby: LobbyState, by: number, action: LobbyAction) => {
  const result = applyLobbyAction(lobby, by, action);
  if (!result.ok) throw new Error(result.why);
  return result.lobby;
};

/** A host and a friend who joined. */
function two(): LobbyState {
  const joined = joinLobby(createLobby(1));
  if (!joined) throw new Error('no seat');
  return joined.lobby;
}

const colors = (lobby: LobbyState) => lobby.slots.map((s) => ('color' in s ? s.color : null));

describe('the lobby', () => {
  it('seats the host and waits for a friend', () => {
    const lobby = createLobby(1);
    expect(lobby.slots.map((s) => s.kind)).toEqual(['human', 'open', 'closed', 'closed']);
    expect(lobbySetup(lobby)).toMatchObject({ ok: false });
  });

  it('starts once the friend is ready', () => {
    let lobby = two();
    expect(joinLobby(lobby)).toBeNull();
    expect(lobbySetup(lobby)).toEqual({ ok: false, why: 'Not everyone is ready.' });
    lobby = apply(lobby, 1, { type: 'me', faction: 'orc', ready: true });
    const start = lobbySetup(lobby);
    if (!start.ok) throw new Error(start.why);
    expect(start.setup.seats.map((s) => [s.player, s.faction])).toEqual([
      ['p1', 'human'],
      ['p2', 'orc'],
    ]);
  });

  it('adds computer players, and takes ready back when the match changes', () => {
    let lobby = apply(two(), 1, { type: 'me', ready: true });
    lobby = apply(lobby, 0, { type: 'slot', slot: 2, kind: 'ai', difficulty: 'hard' });
    expect(lobbySetup(lobby)).toEqual({ ok: false, why: 'Not everyone is ready.' });
    lobby = apply(lobby, 1, { type: 'me', ready: true });
    const start = lobbySetup(lobby);
    expect(start.ok && start.setup.seats.map((s) => s.player)).toEqual(['p1', 'p2', 'ai-2']);
  });

  it('keeps colors apart by swapping them', () => {
    const lobby = apply(two(), 1, { type: 'me', color: 'blue' });
    expect(colors(lobby).slice(0, 2)).toEqual(['red', 'blue']);
  });

  it('lets only the host change the match, and nobody take a friend’s seat', () => {
    expect(applyLobbyAction(two(), 1, { type: 'seed', seed: 2 }).ok).toBe(false);
    expect(applyLobbyAction(two(), 1, { type: 'start' }).ok).toBe(false);
    expect(applyLobbyAction(two(), 0, { type: 'slot', slot: 1, kind: 'closed' }).ok).toBe(false);
  });

  it('needs two sides', () => {
    let lobby = apply(two(), 0, { type: 'team', slot: 1, team: 1 });
    lobby = apply(lobby, 1, { type: 'me', ready: true });
    expect(lobbySetup(lobby)).toEqual({ ok: false, why: 'A match needs two sides.' });
  });

  it('keeps the people when the map changes', () => {
    const lobby = apply(two(), 0, { type: 'map', mapId: 'shrine-isles' });
    expect(lobby.mapId).toBe('shrine-isles');
    expect(lobby.slots.slice(0, 2).map((s) => s.kind)).toEqual(['human', 'human']);
  });

  it('passes the host on and reopens the seat when someone leaves', () => {
    const lobby = leaveLobby(two(), 0);
    expect(lobby.host).toBe(1);
    expect(lobby.slots[0]).toEqual({ kind: 'open' });
  });

  it('reads nothing but lobby actions from a client', () => {
    expect(parseLobbyAction(null)).toBeNull();
    expect(parseLobbyAction({ type: 'slot', slot: 99, kind: 'ai' })).toBeNull();
    expect(parseLobbyAction({ type: 'slot', slot: 1, kind: 'ai', difficulty: 'x' })).toEqual({
      type: 'slot',
      slot: 1,
      kind: 'ai',
    });
    expect(parseLobbyAction({ type: 'me', color: 'mauve', ready: 'yes' })).toEqual({ type: 'me' });
  });
});

describe('neutral raids in the lobby', () => {
  const ready = () => {
    let lobby = two();
    const toggled = applyLobbyAction(lobby, 0, { type: 'raids', on: true });
    if (!toggled.ok) throw new Error(toggled.why);
    lobby = toggled.lobby;
    const marked = applyLobbyAction(lobby, 1, { type: 'me', ready: true });
    if (!marked.ok) throw new Error(marked.why);
    return marked.lobby;
  };
  const setupOfLobby = (lobby: ReturnType<typeof ready>) => {
    const start = lobbySetup(lobby);
    if (!start.ok) throw new Error(start.why);
    return start.setup;
  };

  it('are off unless the host turns them on, which only the host may', () => {
    expect(createLobby(1).neutralRaids).toBeUndefined();
    expect(applyLobbyAction(two(), 1, { type: 'raids', on: true }).ok).toBe(false);
    expect(setupOfLobby(ready()).neutralRaids).toBe(true);
    expect(parseLobbyAction({ type: 'raids', on: true })).toEqual({ type: 'raids', on: true });
    expect(parseLobbyAction({ type: 'raids', on: 'yes' })).toBeNull();
  });

  it('are left out of a match on a map without them', () => {
    const lobby = { ...ready(), mapId: 'the-deep' };
    const slots = lobby.slots.slice(0, 3);
    expect(setupOfLobby({ ...lobby, slots }).neutralRaids).toBeUndefined();
  });
});

describe('the lobby after a match', () => {
  it('keeps the settings, takes a new seed and opens the starts of who is gone', () => {
    const joined = joinLobby(createLobby(1));
    if (!joined) throw new Error('no seat');
    const ready = applyLobbyAction(joined.lobby, joined.slot, { type: 'me', ready: true });
    if (!ready.ok) throw new Error(ready.why);
    const both = rematchLobby(ready.lobby, new Set([0, 1]), 9);
    expect(both).toMatchObject({ mapId: ready.lobby.mapId, seed: 9, host: 0 });
    expect(both.slots).toEqual(
      ready.lobby.slots.map((s) => (s.kind === 'human' ? { ...s, ready: false } : s)),
    );
    expect(readyUp(both, 1).slots[1]).toMatchObject({ kind: 'human', ready: true });
    const alone = rematchLobby(ready.lobby, new Set([1]), 9);
    expect(alone.slots[0]).toEqual({ kind: 'open' });
    expect(alone.host).toBe(1);
    expect(readyUp(alone, 0)).toBe(alone);
  });
});

describe('a lobby with strangers', () => {
  it('cleans nicknames', () => {
    expect(cleanName('  Mira \n  the   Bold ')).toBe('Mira the Bold');
    expect(cleanName('a\u0000b\u200bc\u202e')).toBe('abc');
    expect(cleanName('x'.repeat(40))).toHaveLength(MAX_NAME_LENGTH);
    expect([...cleanName('🐉'.repeat(40))]).toHaveLength(MAX_NAME_LENGTH);
    expect(cleanName('   ')).toBe('');
    expect(cleanName(42)).toBe('');
  });

  it('lets only the host make it public or send somebody away', () => {
    const lobby = joinLobby(createLobby(1, undefined, 'Ann'), 'Ben')?.lobby;
    if (!lobby) throw new Error('no seat');
    expect(lobbyNames(lobby)).toEqual({ p1: 'Ann', p2: 'Ben' });
    expect(applyLobbyAction(lobby, 1, { type: 'public', on: true }).ok).toBe(false);
    expect(applyLobbyAction(lobby, 1, { type: 'kick', slot: 0 }).ok).toBe(false);
    expect(applyLobbyAction(lobby, 0, { type: 'kick', slot: 0 }).ok).toBe(false);
    expect(applyLobbyAction(lobby, 0, { type: 'kick', slot: 2 }).ok).toBe(false);
    expect(apply(lobby, 0, { type: 'public', on: true }).public).toBe(true);
    const after = apply(lobby, 0, { type: 'kick', slot: 1 });
    expect(after.slots[1]).toEqual({ kind: 'open' });
    expect(parseLobbyAction({ type: 'kick', slot: 1.5 })).toBeNull();
    expect(parseLobbyAction({ type: 'public', on: 'yes' })).toBeNull();
  });

  it('summarizes what the list of games shows', () => {
    let lobby = createLobby(1, undefined, 'Ann');
    lobby = apply(lobby, 0, { type: 'slot', slot: 2, kind: 'ai', difficulty: 'hard' });
    expect(lobbySummary(lobby)).toEqual({
      mapId: lobby.mapId,
      host: 'Ann',
      seats: [
        { kind: 'human', name: 'Ann', faction: 'human', team: 1 },
        { kind: 'open' },
        { kind: 'ai', faction: 'human', team: 3, difficulty: 'hard' },
      ],
      raids: false,
    });
  });
});
