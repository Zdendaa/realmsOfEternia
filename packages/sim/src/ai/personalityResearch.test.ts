import { prerequisitesOf, type AiPersonalityId, type TechId } from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { play, setupOf, type Play } from '../test/aiMatch.js';

/**
 * The personalities' research in whole matches: Hard computer players against one
 * another (and a human who does nothing), on several seeds. One seed alone is too
 * fragile: a small change elsewhere lets another player be overrun first, or a camp hold
 * its ore longer, and the whole match goes differently. Timings are checked on the
 * median over the seeds on which the personality still stands at the minute checked
 * (one that was overrun researches nothing more); the rules on every match.
 */
const SEEDS = [1, 2, 3, 4, 5, 6];
/** The fewest matches a timing is taken from. */
const FEWEST = 3;
const LENGTH_MINUTES = 27;
const ids: readonly AiPersonalityId[] = ['balanced', 'aggressive', 'defensive'];
const players = { balanced: 'ai-1', aggressive: 'ai-2', defensive: 'ai-3' } as const;

interface Played {
  seed: number;
  match: Play;
  /** The minute each personality finished each technology. */
  finished: Map<string, number>;
  /** Whether a Library site appeared while its owner had no gold mine. */
  libraryBeforeGold: boolean;
  /** The minute each personality lost, if it did. */
  lost: Map<AiPersonalityId, number>;
}

function playSeed(seed: number): Played {
  const match = play(
    setupOf(
      ids.map((p) => ['hard', p] as const),
      seed,
    ),
  );
  const finished = new Map<string, number>();
  const libraries = new Set<string>();
  const lost = new Map<AiPersonalityId, number>();
  let libraryBeforeGold = false;
  for (let second = 1; second <= LENGTH_MINUTES * 60; second++) {
    match.run(SIMULATION_TICK_RATE);
    for (const id of ids) {
      const player = players[id];
      if (!lost.has(id) && match.state.outcome[player]?.result === 'lost')
        lost.set(id, second / 60);
      for (const tech of match.state.research[player]?.done ?? []) {
        if (!finished.has(`${id} ${tech}`)) finished.set(`${id} ${tech}`, second / 60);
      }
      const mine = match.state.buildings.filter((b) => b.ownerId === player);
      const library = mine.some((b) => b.type === 'library' && b.status === 'construction');
      const gold = mine.some((b) => b.type === 'goldMine');
      // A site is new; a mine could have fallen since, which these three don't see.
      if (library && !gold && !libraries.has(id)) libraryBeforeGold = true;
      if (library) libraries.add(id);
    }
  }
  return { seed, match, finished, libraryBeforeGold, lost };
}

const matches = SEEDS.map(playSeed);

/**
 * The median minute over the seeds on which `id` still stood at `minute`; never finished
 * counts as never.
 */
function median(id: AiPersonalityId, tech: TechId, minute: number): number {
  const standing = matches.filter((m) => (m.lost.get(id) ?? Infinity) > minute);
  expect(
    standing.length,
    `${id} stood at minute ${minute} in too few matches`,
  ).toBeGreaterThanOrEqual(FEWEST);
  const minutes = standing
    .map((m) => m.finished.get(`${id} ${tech}`) ?? Infinity)
    .sort((a, b) => a - b);
  const middle = Math.floor(minutes.length / 2);
  return minutes.length % 2 === 1
    ? (minutes[middle] as number)
    : ((minutes[middle - 1] as number) + (minutes[middle] as number)) / 2;
}

const by = (id: AiPersonalityId, tech: TechId, minute: number) =>
  expect(median(id, tech, minute), `${id} ${tech}`).toBeLessThanOrEqual(minute);

describe('the personalities’ research in matches', () => {
  // Research is paid from what the soldiers leave, so only the first steps are early;
  // how fast the rest come depends on how the match goes.
  it('has Balanced start on its soldiers and siege engines early', () => {
    by('balanced', 'engineering', 20);
    by('balanced', 'forgedBlades1', 21);
  });

  it('has Aggressive start on better soldiers early', () => {
    // Both 22 since B.2 (each extra builder adds less): 21.3 and 21.65 on seeds 1–6.
    // Since P.7 it goes for the Shrine from minute 15 or so and builds the middle's mine
    // first: blades 19.1, engineering 23.3 (siege comes later; the limit is 24).
    by('aggressive', 'forgedBlades1', 22);
    // The skeleton waves from minute 12 (D.2) cost it about a minute: 24.7, limit 25.
    by('aggressive', 'engineering', 25);
  });

  it('has Defensive crossbows and sturdier walls by minute 25', () => {
    by('defensive', 'masonry', 22);
    by('defensive', 'mechanics', 24);
    by('defensive', 'reinforcedMasonry1', 26);
    for (const { seed, match } of matches) {
      const own = match.state.buildings.filter((b) => b.ownerId === players.defensive);
      const tower = own.some((b) => b.type === 'crossbowTower' || b.type === 'stoneTower');
      expect(tower, `seed ${seed}`).toBe(true);
    }
  });

  it('has each pay for all it researched, through commands the rules accept', () => {
    for (const { seed, match, libraryBeforeGold } of matches) {
      for (const id of ids) {
        const player = players[id];
        const asked = match.given.flatMap((g) =>
          g.player === player && g.command.type === 'startResearch' ? [g.command.tech] : [],
        );
        for (const tech of match.state.research[player]?.done ?? []) {
          expect(asked, `seed ${seed} ${id}`).toContain(tech);
          for (const needed of prerequisitesOf(tech)) {
            expect(asked.indexOf(needed)).toBeLessThan(asked.indexOf(tech));
          }
        }
      }
      expect(libraryBeforeGold, `seed ${seed}`).toBe(false);
      expect(match.refused, `seed ${seed}`).toEqual([]);
    }
  });
});
