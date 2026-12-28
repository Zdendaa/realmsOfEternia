import type { SavedGame } from './save.js';

/**
 * The oldest save version that still loads. Versions below it were refused before
 * migrations existed (the shape of the state then changed in ways nobody migrated).
 */
export const OLDEST_SAVE_VERSION = 4;

/** One step: a save of version `n` in, a save of version `n + 1` out. Pure. */
export type SaveMigration = (save: SavedGame) => SavedGame;

/**
 * `MIGRATIONS[n]` takes a save from version `n` to `n + 1`. Whoever raises `SAVE_VERSION`
 * from `n` to `n + 1` adds the step here (even when it only stamps the new version: a new
 * optional field that old maps never get needs no data changed) and a golden save of
 * version `n` to `fixtures/` that loads through it (see `migrations.test.ts`).
 */
export const MIGRATIONS: Readonly<Record<number, SaveMigration>> = {
  // 4 → 5: the cave's noise and dragon (`GameState.cave`). Optional, and only maps whose cave
  // has a lair get it, so a version 4 save needs no data changed: just the new stamp.
  4: (save) => save,
  // 5 → 6: every seat names its faction. Older matches were all Human, and the state of an
  // all-Human match carries no faction at all, so only the setup gains a field.
  5: (save) => ({
    ...save,
    setup: {
      ...save.setup,
      seats: save.setup.seats.map((seat) => ({ ...seat, faction: seat.faction ?? 'human' })),
    },
  }),
  // 6 → 7: neutral raids became a choice of the setup. A save that still fits its map was
  // played with whatever waves the map had, so it keeps them.
  6: (save) => ({ ...save, setup: { ...save.setup, neutralRaids: true } }),
};

/** True when a save of this version can be brought to `target`. */
export const canMigrate = (version: number, target: number): boolean =>
  Number.isInteger(version) &&
  version >= OLDEST_SAVE_VERSION &&
  version <= target &&
  Array.from({ length: target - version }, (_, i) => version + i).every(
    (from) => MIGRATIONS[from] !== undefined,
  );

/** Runs every step from `version` up to `target`. Call `canMigrate` first. */
export function migrateSave(save: SavedGame, version: number, target: number): SavedGame {
  let migrated = save;
  for (let from = version; from < target; from++) {
    const step = MIGRATIONS[from];
    if (!step) throw new Error(`no save migration from version ${from}`);
    migrated = step(migrated);
  }
  return migrated;
}
