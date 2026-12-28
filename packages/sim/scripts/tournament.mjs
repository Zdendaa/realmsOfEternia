/**
 * Plays a set of headless AI-against-AI matches on several processes and sums them up.
 *
 *   node scripts/tournament.mjs <set> [--seeds 2] [--first-seed 1] [--limit 45]
 *                                [--jobs 6] [--json out.json] [--map skirmish]
 *
 * WAVES=on in the environment plays with the neutral raids (skeleton waves; off by default).
 *
 * Sets: difficulty, personality, mirror, crowd, pair:..., faction:<a>:<b>:<difficulty>:<personality a>:<personality b> (src/tournament/matchups.ts).
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const [set, ...rest] = process.argv.slice(2);
const option = (name, fallback) => {
  const at = rest.indexOf(`--${name}`);
  return at < 0 ? fallback : rest[at + 1];
};
if (!set) {
  console.error('which set? difficulty, personality, mirror or crowd');
  process.exit(1);
}
const jobs = Number(option('jobs', Math.max(1, availableParallelism() - 3)));
const root = fileURLToPath(new URL('..', import.meta.url));
const matches = [];
const started = Date.now();

await Promise.all(
  Array.from({ length: jobs }, (_, shard) => {
    const child = spawn('npx', ['vitest', 'run', 'src/tournament/tournament.test.ts'], {
      cwd: root,
      env: {
        ...process.env,
        TOURNAMENT: set,
        SEEDS: option('seeds', '2'),
        FIRST_SEED: option('first-seed', '1'),
        LIMIT: option('limit', '45'),
        MAP: option('map', 'skirmish'),
        SHARD: `${shard}/${jobs}`,
      },
    });
    let buffer = '';
    let all = '';
    child.stdout.on('data', (data) => {
      all += data;
      buffer += data;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        const at = line.indexOf('MATCH {');
        if (at >= 0) matches.push(JSON.parse(line.slice(at + 6)));
      }
    });
    child.stderr.on('data', (data) => (all += data));
    return new Promise((resolve, reject) =>
      child.on('exit', (code) =>
        code === 0 ? resolve() : reject(new Error(`shard ${shard} failed:\n${all.slice(-3000)}`)),
      ),
    );
  }),
);

matches.sort((a, b) => a.index - b.index);
const groups = new Map();
for (const match of matches) {
  if (!groups.has(match.group)) groups.set(match.group, []);
  groups.get(match.group).push(match);
}
const middle = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : '-';
};
for (const [group, list] of groups) {
  const decided = list.filter((m) => m.winners);
  const minutes = decided.map((m) => m.minutes);
  let line = `${group.padEnd(34)} ${decided.length}/${list.length} decided`;
  line += ` · minutes: median ${middle(minutes)}, longest ${minutes.length ? Math.max(...minutes) : '-'}`;
  // In a duel the first contender is the one the group names first.
  if (list.every((m) => m.contenders.length === 2)) {
    const first = decided.filter((m) => m.winners.includes(0)).length;
    line += ` · first wins ${first}, second ${decided.length - first}`;
    const corner = decided.filter((m) => m.winners.some((w) => m.contenders[w].slot === 0)).length;
    line += ` · from slot 0: ${corner}`;
  }
  console.log(line);
}
// How each personality played, by difficulty, over every seat of every match.
const seats = new Map();
for (const match of matches) {
  match.contenders.forEach((contender, i) => {
    const key = `${(contender.faction ?? 'human').padEnd(5)} ${contender.difficulty.padEnd(7)} ${contender.personality}`;
    if (!seats.has(key)) seats.set(key, []);
    seats.get(key).push(match.players[i]);
  });
}
const mean = (values) => {
  const known = values.filter((v) => v !== null);
  return known.length ? (known.reduce((a, b) => a + b, 0) / known.length).toFixed(1) : '-';
};
const COLUMNS = [
  ['towers', (p) => p.towers],
  ['walls', (p) => p.walls],
  ['1st attack min', (p) => p.firstAttack],
  ['army then', (p) => p.firstArmy],
  ['attacks', (p) => p.raids],
  ['hit while out', (p) => p.hitWhileOut],
  ['recalls', (p) => p.recalls],
  ['army 10m', (p) => p.armyAt10],
  ['army 20m', (p) => p.armyAt20],
  ['army peak', (p) => p.armyPeak],
  ['trained', (p) => p.soldiersTrained],
  ['roost min', (p) => p.roostAt ?? null],
  ['fliers', (p) => p.fliersPeak ?? null],
  // Older reports (before the Market) have neither.
  ['traded', (p) => p.traded ?? null],
  ['markets', (p) => (p.market === undefined ? null : Number(p.market))],
  ['shrine min', (p) => p.shrineAt ?? null],
  ['stuck s', (p) => p.stuck ?? null],
];
console.log(
  `\n${'difficulty personality'.padEnd(20)} seats ${COLUMNS.map(([n]) => n.padStart(Math.max(8, n.length))).join(' ')}   attacked`,
);
for (const [key, list] of [...seats].sort(([a], [b]) => a.localeCompare(b))) {
  const cells = COLUMNS.map(([name, of]) => mean(list.map(of)).padStart(Math.max(8, name.length)));
  const attacked = list.filter((p) => p.firstAttack !== null).length;
  console.log(
    `${key.padEnd(22)} ${String(list.length).padStart(3)} ${cells.join(' ')}   ${attacked}/${list.length}`,
  );
}

const refused = matches.reduce((sum, m) => sum + m.refused, 0);
const capped = matches.reduce((sum, m) => sum + (m.capped ?? 0), 0);
const stuck = matches.flatMap((m) => m.players.map((p) => ({ index: m.index, ...p })));
const worst = stuck.reduce((a, b) => ((b.stuck ?? 0) > (a?.stuck ?? 0) ? b : a), null);
if (worst?.stuckAt) {
  console.log(
    `\nlongest march standing still: ${worst.stuck} s at ${worst.stuckAt.x}, ${worst.stuckAt.z} (match ${worst.index})`,
  );
}
const fallen = matches.flatMap((m) => m.players.map((p) => p.fellTo)).filter(Boolean);
const sent = matches.reduce((sum, m) => sum + m.waveSent, 0);
if (sent > 0) {
  const killed = matches.reduce((sum, m) => sum + m.waveKilled, 0);
  console.log(
    `\nwaves: ${killed}/${sent} skeletons killed · halls fallen ${fallen.length}, ` +
      `to waves alone ${fallen.filter((f) => f === 'waves').length}, ` +
      `to waves and players ${fallen.filter((f) => f === 'both').length}`,
  );
}
const decided = matches.filter((m) => m.winners).length;
console.log(
  `\n${matches.length} matches, ${decided} decided, ${refused} refused commands, ${capped} capped searches, ` +
    `tick mean ${(matches.reduce((s, m) => s + m.tickMean, 0) / matches.length).toFixed(2)} ms, ` +
    `slowest ${Math.max(...matches.map((m) => m.tickMax))} ms · ${Math.round((Date.now() - started) / 1000)} s`,
);
const out = option('json', null);
if (out) writeFileSync(out, JSON.stringify(matches, null, 1));
