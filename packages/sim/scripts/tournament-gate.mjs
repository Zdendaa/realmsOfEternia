/**
 * The tournament part of the invariance gate (docs/phase-9c-plan.md): plays a fixed set of
 * AI-against-AI matches on the maps that exist and compares every result with the
 * recorded baseline, which must come out identical (not "within the usual variation").
 *
 *   node scripts/tournament-gate.mjs            compare with baselines/tournament-gate.json
 *   node scripts/tournament-gate.mjs --record   play again and write the baseline
 *
 * Recorded at the commit before the cave work (after F.4). Re-record only for a change
 * meant to alter how these maps play, and say so in the commit. About 4 minutes.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const baselinePath = join(root, 'baselines', 'tournament-gate.json');
const record = process.argv.includes('--record');
const SEEDS = 6;
const RUNS = [
  { set: 'pair:normal:balanced:aggressive', map: 'skirmish' },
  { set: 'pair:hard:defensive:balanced', map: 'skirmish' },
  { set: 'pair:normal:balanced:aggressive', map: 'shrine-isles' },
  { set: 'pair:hard:defensive:balanced', map: 'shrine-isles' },
];

const dir = mkdtempSync(join(tmpdir(), 'roe-gate-'));
const results = {};
for (const [i, { set, map }] of RUNS.entries()) {
  const json = join(dir, `run${i}.json`);
  const run = spawnSync(
    'node',
    [
      join(root, 'scripts/tournament.mjs'),
      set,
      '--seeds',
      String(SEEDS),
      '--map',
      map,
      '--json',
      json,
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 },
  );
  if (run.status !== 0) {
    console.error(run.stdout.slice(-2000), run.stderr.slice(-2000));
    process.exit(1);
  }
  // Wall-clock timings differ from run to run; everything else must not.
  const matches = JSON.parse(readFileSync(json, 'utf8')).map(
    ({ tickMean: _mean, tickMax: _max, ...rest }) => rest,
  );
  const key = `${set} @ ${map}`;
  results[key] = {
    hash: createHash('sha256').update(JSON.stringify(matches)).digest('hex').slice(0, 16),
    decided: matches.filter((m) => m.winners).length,
    matches: matches.length,
    // Who won each match and when: enough to see what moved when the hash differs.
    summary: matches.map((m) => `${m.index}:${m.winners?.join('+') ?? '-'}@${m.minutes}`).join(' '),
  };
  console.log(
    `${key}: ${results[key].decided}/${results[key].matches} decided, ${results[key].hash}`,
  );
}

if (record) {
  writeFileSync(baselinePath, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`recorded ${baselinePath}`);
} else if (!existsSync(baselinePath)) {
  console.error('no baseline: run with --record first');
  process.exit(1);
} else {
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  let same = true;
  for (const [key, now] of Object.entries(results)) {
    if (baseline[key]?.hash === now.hash) continue;
    same = false;
    console.error(
      `\nDIFFERENT: ${key}\n  baseline ${baseline[key]?.summary}\n  now      ${now.summary}`,
    );
  }
  console.log(same ? '\nidentical to the baseline' : '\nthe results moved: find what leaked');
  process.exit(same ? 0 : 1);
}
