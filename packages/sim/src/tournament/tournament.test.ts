/**
 * Test-only: the tournament runner (`pnpm --filter @roe/sim tournament`). Skipped in
 * normal test runs. Each process plays its share of a set of fixtures and prints one
 * line of JSON per match; `scripts/tournament.mjs` starts the processes and sums up.
 */
import { describe, it } from 'vitest';
import { fixturesOf } from './matchups.js';
import { playMatch } from './playMatch.js';

const host = globalThis as unknown as {
  process: { env: Record<string, string | undefined>; stdout: { write(text: string): void } };
};
const { env } = host.process;

describe.skipIf(!env.TOURNAMENT)('tournament', () => {
  it(
    'plays its share of the matches',
    () => {
      const fixtures = fixturesOf(
        env.TOURNAMENT as string,
        Number(env.SEEDS ?? 2),
        Number(env.FIRST_SEED ?? 1),
      );
      const [shard, shards] = (env.SHARD ?? '0/1').split('/').map(Number) as [number, number];
      for (let i = shard; i < fixtures.length; i += shards) {
        const fixture = fixtures[i];
        if (!fixture) continue;
        const report = playMatch(
          fixture.contenders,
          fixture.seed,
          Number(env.LIMIT ?? 45),
          env.MAP ?? 'skirmish',
          env.WAVES !== 'off',
        );
        host.process.stdout.write(`MATCH ${JSON.stringify({ index: i, ...fixture, ...report })}\n`);
      }
    },
    60 * 60 * 1000,
  );
});
