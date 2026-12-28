import { SKIRMISH_MAP, SKIRMISH_SETTLEMENT, THE_DEEP_MAP } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { triggersOf } from '../mission/mission.js';
import { stepGame } from '../tick/stepGame.js';
import { createMatch } from '../match/setup.js';
import { V4_HASH_300_LATER, V4_HASH_AT_SAVE, V4_SAVE } from './fixtures/v4FourCorners.js';
import {
  V5_CAVE_AT_SAVE,
  V5_DRAGON_300_LATER,
  V5_HASH_300_LATER,
  V5_HASH_AT_SAVE,
  V5_SAVE,
} from './fixtures/v5TheDeep.js';
import { V6_HASH_300_LATER, V6_HASH_AT_SAVE, V6_SAVE } from './fixtures/v6TheDeep.js';
import { hashState } from './hash.js';
import { canMigrate, MIGRATIONS, OLDEST_SAVE_VERSION } from './migrations.js';
import { decodeSave, encodeSave, readSaveHead, saveGame, SAVE_VERSION } from './save.js';

// Four Corners as the version 4 save was made on it, before its skeleton waves (D.2): saves
// check the map's data, so it is the same map minus its mission. The current Four Corners
// refuses that save, like any map edited since.
const SKIRMISH_MAP_V4 = { ...SKIRMISH_MAP, mission: undefined };

const CONTENTS = [
  { map: SKIRMISH_MAP_V4, settlement: SKIRMISH_SETTLEMENT },
  { map: THE_DEEP_MAP, settlement: SKIRMISH_SETTLEMENT },
];

describe('save migrations', () => {
  it('has a step for every version between the oldest and the current one', () => {
    for (let from = OLDEST_SAVE_VERSION; from < SAVE_VERSION; from++) {
      expect(MIGRATIONS[from], `migration from version ${from}`).toBeTypeOf('function');
    }
    expect(canMigrate(OLDEST_SAVE_VERSION, SAVE_VERSION)).toBe(true);
    expect(canMigrate(OLDEST_SAVE_VERSION - 1, SAVE_VERSION)).toBe(false);
    expect(canMigrate(SAVE_VERSION + 1, SAVE_VERSION)).toBe(false);
    expect(canMigrate(4.5, SAVE_VERSION)).toBe(false);
  });

  // A match saved by the code of version 4 (Four Corners, a human and a computer player,
  // 600 ticks in). Never regenerate it: it stands for saves players already have. Whatever
  // is added to the state since must leave a map that doesn't use it exactly as it was.
  describe('a golden save of version 4', () => {
    it('is really version 4', () => {
      expect(readSaveHead(V4_SAVE)?.version).toBe(4);
    });

    it('loads, with the state exactly as it was saved', () => {
      const loaded = decodeSave(V4_SAVE, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      expect(hashState(loaded.save.state)).toBe(V4_HASH_AT_SAVE);
    });

    it('goes on exactly as the match did when it was saved', () => {
      const loaded = decodeSave(V4_SAVE, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      const { world } = createMatch(SKIRMISH_MAP_V4, SKIRMISH_SETTLEMENT, loaded.save.setup);
      let state = loaded.save.state;
      const ctx = createSimContext(world, state, { visions: ['local'] });
      for (let i = 0; i < 300; i++) state = stepGame(ctx, state).state;
      expect(hashState(state)).toBe(V4_HASH_300_LATER);
    }, 60_000);

    it('is refused by Four Corners as it is now, with its skeleton waves', () => {
      const now = [{ map: SKIRMISH_MAP, settlement: SKIRMISH_SETTLEMENT }];
      expect(decodeSave(V4_SAVE, now).ok).toBe(false);
    });

    it('is refused when its map has been edited since', () => {
      const edited = [{ map: { ...SKIRMISH_MAP, size: 100 }, settlement: SKIRMISH_SETTLEMENT }];
      const loaded = decodeSave(V4_SAVE, edited);
      expect(loaded.ok).toBe(false);
    });
  });

  // A match saved by the code of version 5 (The Deep, 100 ticks in, the dragon asleep with its
  // countdown running). Never regenerate it either: it is what the next migration must load.
  describe('a golden save of version 5', () => {
    it('is really version 5, with the cave in its state', () => {
      expect(readSaveHead(V5_SAVE)?.version).toBe(5);
      const loaded = decodeSave(V5_SAVE, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      expect(loaded.save.state.cave).toEqual(V5_CAVE_AT_SAVE);
    });

    it('loads with the state exactly as it was saved', () => {
      const loaded = decodeSave(V5_SAVE, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      expect(hashState(loaded.save.state)).toBe(V5_HASH_AT_SAVE);
    });

    it('goes on exactly as the match did: the countdown ends and the dragon wakes', () => {
      const loaded = decodeSave(V5_SAVE, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      const { world } = createMatch(THE_DEEP_MAP, SKIRMISH_SETTLEMENT, loaded.save.setup);
      let state = loaded.save.state;
      const ctx = createSimContext(world, state, { visions: ['local'] });
      for (let i = 0; i < 300; i++) state = stepGame(ctx, state).state;
      expect(hashState(state)).toBe(V5_HASH_300_LATER);
      expect(state.cave?.dragon.mode).toBe(V5_DRAGON_300_LATER);
    }, 60_000);

    it('is refused when the map has been edited since (a lair moved)', () => {
      const moved = {
        ...THE_DEEP_MAP,
        cave: { ...THE_DEEP_MAP.cave, lair: { x: -18, z: 19 } },
      };
      expect(decodeSave(V5_SAVE, [{ map: moved, settlement: SKIRMISH_SETTLEMENT }]).ok).toBe(false);
    });
  });

  // Version 6 played the skirmish maps with their waves always; the map data is the same
  // today, so such a save still fits, and must not lose them.
  it('keeps the waves of a version 6 match on a map that has them', () => {
    const content = { map: SKIRMISH_MAP, settlement: SKIRMISH_SETTLEMENT };
    const loaded = decodeSave(V4_SAVE, CONTENTS);
    if (!loaded.ok) throw new Error(loaded.issue);
    const { setup } = loaded.save;
    const { world, state } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, setup);
    const ctx = createSimContext(world, state);
    const save = saveGame(ctx, content, setup, state, []);
    const info = { name: 'old', savedAt: 0, mapName: 'Four Corners', players: 2, tick: 0 };
    const old = encodeSave(save, info).replace(`"version":${SAVE_VERSION}`, '"version":6');
    const again = decodeSave(old, [content]);
    if (!again.ok) throw new Error(again.issue);
    expect(again.save.setup.neutralRaids).toBe(true);
    const played = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, again.save.setup);
    expect(triggersOf(played.world.map)).toHaveLength(10);
  });

  it('a version 4 save has no cave and gets none', () => {
    const loaded = decodeSave(V4_SAVE, CONTENTS);
    if (!loaded.ok) throw new Error(loaded.issue);
    expect('cave' in loaded.save.state).toBe(false);
  });

  // A match saved by the code of version 6 (The Deep, both seats naming their faction).
  describe('a golden save of version 6', () => {
    it('is really version 6, and every seat names its faction', () => {
      expect(readSaveHead(V6_SAVE)?.version).toBe(6);
      const loaded = decodeSave(V6_SAVE, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      expect(loaded.save.setup.seats.map((seat) => seat.faction)).toEqual(['human', 'human']);
    });

    it('loads with the state as saved, and goes on exactly as the match did', () => {
      const loaded = decodeSave(V6_SAVE, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      expect(hashState(loaded.save.state)).toBe(V6_HASH_AT_SAVE);
      const { world } = createMatch(THE_DEEP_MAP, SKIRMISH_SETTLEMENT, loaded.save.setup);
      let state = loaded.save.state;
      const ctx = createSimContext(world, state, { visions: ['local'] });
      for (let i = 0; i < 300; i++) state = stepGame(ctx, state).state;
      expect(hashState(state)).toBe(V6_HASH_300_LATER);
    }, 60_000);
  });

  it('brings older saves to version 6: every seat is Human, nothing else changes', () => {
    for (const text of [V4_SAVE, V5_SAVE]) {
      const loaded = decodeSave(text, CONTENTS);
      if (!loaded.ok) throw new Error(loaded.issue);
      expect(loaded.save.setup.seats.every((seat) => seat.faction === 'human')).toBe(true);
      expect('factions' in loaded.save.state).toBe(false);
    }
    // The version 5 state is exactly the version 6 one of the same match (the golden hashes agree).
    expect(V5_HASH_AT_SAVE).toBe(V6_HASH_AT_SAVE);
    expect(V5_HASH_300_LATER).toBe(V6_HASH_300_LATER);
  });
});
