/** Test-only: the matches the tournament plays. */
import type { AiDifficultyId, AiPersonalityId, FactionId } from '@roe/game-data';
import type { Contender } from './playMatch.js';

export interface Fixture {
  /** What this match belongs to; results are summed per group. */
  group: string;
  seed: number;
  contenders: Contender[];
}

const PERSONALITIES: readonly AiPersonalityId[] = ['balanced', 'aggressive', 'defensive'];

/**
 * One against one on opposite corners, `a` against `b`, each seed played from both sides,
 * so neither gains by its corner. `a` is always contender 0.
 */
function duels(
  group: string,
  a: Omit<Contender, 'slot'>,
  b: Omit<Contender, 'slot'>,
  seeds: number,
  first: number,
): Fixture[] {
  return Array.from({ length: seeds }, (_, i) => i + first).flatMap((seed) =>
    [0, 1].map((side) => ({
      group,
      seed,
      contenders: [
        { ...a, slot: side },
        { ...b, slot: 1 - side },
      ],
    })),
  );
}

const of = (difficulty: AiDifficultyId, personality: AiPersonalityId = 'balanced') => ({
  difficulty,
  personality,
});

/**
 * `pair:<difficulty>:<a>:<b>[:<without>]`: one pairing of personalities alone, for
 * finding out why it goes as it does. `without`: research switched off for `a`, `b` or
 * `both`.
 */
function pairFixtures(set: string, seeds: number, first: number): Fixture[] {
  const [, difficulty, a, b, without] = set.split(':') as [
    string,
    AiDifficultyId,
    AiPersonalityId,
    AiPersonalityId,
    string | undefined,
  ];
  const side = (personality: AiPersonalityId, name: string) => ({
    ...of(difficulty, personality),
    ...(without === name || without === 'both'
      ? { overrides: { off: ['research' as const] } }
      : {}),
  });
  return duels(set, side(a, 'a'), side(b, 'b'), seeds, first);
}

/**
 * `faction:<factionA>:<factionB>:<difficulty>:<personalityA>:<personalityB>`: one pairing
 * of two factions (the same or not), each seed played from both corners.
 */
function factionFixtures(set: string, seeds: number, first: number): Fixture[] {
  const [, fa, fb, difficulty, pa, pb] = set.split(':') as [
    string,
    FactionId,
    FactionId,
    AiDifficultyId,
    AiPersonalityId,
    AiPersonalityId,
  ];
  return duels(
    set,
    { ...of(difficulty, pa), faction: fa },
    { ...of(difficulty, pb), faction: fb },
    seeds,
    first,
  );
}

/** The sets of matches, by name. `seeds` per pairing; `first` is the first seed. */
export function fixturesOf(set: string, seeds: number, first: number): Fixture[] {
  switch (set) {
    // Every pair of difficulties, with each personality in turn (both sides alike).
    case 'difficulty':
      return (
        [
          ['hard', 'easy'],
          ['hard', 'normal'],
          ['normal', 'easy'],
        ] as const
      ).flatMap(([a, b]) =>
        PERSONALITIES.flatMap((p) => duels(`${a} vs ${b}`, of(a, p), of(b, p), seeds, first)),
      );
    // One pairing alone, for tuning it.
    case 'hard-normal':
      return PERSONALITIES.flatMap((p) =>
        duels('hard vs normal', of('hard', p), of('normal', p), seeds, first),
      );
    // Every pair of personalities on Normal and on Hard.
    case 'personality':
      return (['normal', 'hard'] as const).flatMap((difficulty) =>
        (
          [
            ['balanced', 'aggressive'],
            ['balanced', 'defensive'],
            ['aggressive', 'defensive'],
          ] as const
        ).flatMap(([a, b]) =>
          duels(`${difficulty}: ${a} vs ${b}`, of(difficulty, a), of(difficulty, b), seeds, first),
        ),
      );
    // Equal opponents: how long matches between them take.
    case 'mirror':
      return (['easy', 'normal', 'hard'] as const).flatMap((difficulty) =>
        PERSONALITIES.flatMap((p) =>
          duels(`${difficulty} mirror`, of(difficulty, p), of(difficulty, p), seeds, first),
        ),
      );
    // Four players, each alone, and two against two.
    case 'crowd':
      return Array.from({ length: seeds }, (_, i) => i + first).flatMap((seed) =>
        (['normal', 'hard'] as const).flatMap((difficulty) => [
          {
            group: `${difficulty}: four, each alone`,
            seed,
            contenders: [0, 1, 2, 3].map((n) => ({
              ...of(difficulty, PERSONALITIES[(n + seed) % 3] ?? 'balanced'),
              slot: (n + seed) % 4,
            })),
          },
          {
            group: `${difficulty}: two against two`,
            seed,
            contenders: [0, 1, 2, 3].map((n) => ({
              ...of(difficulty, PERSONALITIES[(n + seed) % 3] ?? 'balanced'),
              slot: n,
              team: 1 + (n % 2),
            })),
          },
        ]),
      );
    default:
      if (set.startsWith('pair:')) return pairFixtures(set, seeds, first);
      if (set.startsWith('faction:')) return factionFixtures(set, seeds, first);
      throw new Error(`no such set of fixtures: ${set}`);
  }
}
