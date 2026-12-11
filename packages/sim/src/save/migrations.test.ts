import { SKIRMISH_MAP, SKIRMISH_SETTLEMENT } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { stepGame } from '../tick/stepGame.js';
import { createMatch } from '../match/setup.js';
import { V4_HASH_300_LATER, V4_HASH_AT_SAVE, V4_SAVE } from './fixtures/v4FourCorners.js';
import { hashState } from './hash.js';
import { canMigrate, MIGRATIONS, OLDEST_SAVE_VERSION } from './migrations.js';
import { decodeSave, readSaveHead, SAVE_VERSION } from './save.js';

const CONTENTS = [{ map: SKIRMISH_MAP, settlement: SKIRMISH_SETTLEMENT }];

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
      const { world } = createMatch(SKIRMISH_MAP, SKIRMISH_SETTLEMENT, loaded.save.setup);
      let state = loaded.save.state;
      const ctx = createSimContext(world, state, { visions: ['local'] });
      for (let i = 0; i < 300; i++) state = stepGame(ctx, state).state;
      expect(hashState(state)).toBe(V4_HASH_300_LATER);
    }, 60_000);

    it('is refused when its map has been edited since', () => {
      const edited = [{ map: { ...SKIRMISH_MAP, size: 100 }, settlement: SKIRMISH_SETTLEMENT }];
      const loaded = decodeSave(V4_SAVE, edited);
      expect(loaded.ok).toBe(false);
    });
  });
});
