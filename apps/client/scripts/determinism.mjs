/**
 * Checks that the simulation computes bit for bit the same in every engine
 * (`packages/sim/src/test/determinism.ts`), with Node as the reference.
 *
 *   node scripts/determinism.mjs           Node, Chrome, Firefox, JavaScriptCore (Safari)
 *   node scripts/determinism.mjs --serve   also waits for any browser you open by hand
 *
 * Browsers run headless and muted. Missing ones are skipped. A few minutes.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const work = mkdtempSync(join(tmpdir(), 'roe-determinism-'));
const probe = fileURLToPath(
  new URL('../../../packages/sim/src/test/determinism.ts', import.meta.url),
);
const entry = join(work, 'entry.ts');
writeFileSync(
  entry,
  `import { determinismProbe } from ${JSON.stringify(probe)};
const host = globalThis as any;
const lines = determinismProbe();
if (host.window) {
  host.document.body.textContent = 'Done: ' + lines.length + ' checkpoints sent.';
  void fetch('/result', { method: 'POST', body: JSON.stringify({ agent: host.navigator.userAgent, lines }) });
} else {
  (host.print ?? console.log)(lines.join('\\n'));
}
`,
);
await build({
  configFile: false,
  logLevel: 'warn',
  resolve: { conditions: ['@roe/source', 'module', 'browser', 'development|production'] },
  build: {
    outDir: join(work, 'out'),
    minify: false,
    emptyOutDir: true,
    lib: { entry, formats: ['iife'], name: 'probe', fileName: () => 'probe.js' },
  },
});
const bundle = join(work, 'out', 'probe.js');

const run = (command, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args);
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) =>
      code === 0 ? resolve(out.trim().split('\n')) : reject(new Error(err.slice(-2000))),
    );
  });

let received = null;
const server = createServer((request, response) => {
  if (request.method === 'POST') {
    let body = '';
    request.on('data', (d) => (body += d));
    request.on('end', () => {
      response.end();
      received?.(JSON.parse(body));
    });
    return;
  }
  const js = request.url === '/probe.js';
  response.setHeader('content-type', js ? 'text/javascript' : 'text/html');
  response.end(
    js
      ? readFileSync(bundle)
      : '<!doctype html><meta charset="utf-8"><body>Computing, this takes a few minutes…</body><script>setTimeout(() => document.head.append(Object.assign(document.createElement("script"), { src: "/probe.js" })), 100)</script>',
  );
});
const serve = process.argv.includes('--serve');
await new Promise((resolve) => server.listen(serve ? 4310 : 0, resolve));
const url = `http://localhost:${server.address().port}/`;

const inBrowser = async (command, args) => {
  const result = new Promise((resolve) => (received = resolve));
  const child = spawn(command, [...args, url], { stdio: 'ignore' });
  let timer;
  const late = new Promise(
    (_, reject) =>
      (timer = setTimeout(() => reject(new Error('no answer in 15 minutes')), 900_000)),
  );
  try {
    return (await Promise.race([result, late])).lines;
  } finally {
    clearTimeout(timer);
    const gone = new Promise((resolve) => child.on('close', resolve));
    child.kill();
    await gone;
  }
};

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FIREFOX = '/Applications/Firefox.app/Contents/MacOS/firefox';
const JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc';
const profile = (name) => {
  const dir = join(work, name);
  mkdirSync(dir);
  return dir;
};
const engines = [
  [
    'Chrome',
    CHROME,
    () =>
      inBrowser(CHROME, [
        '--headless=new',
        '--mute-audio',
        '--no-first-run',
        `--user-data-dir=${profile('chrome')}`,
      ]),
  ],
  [
    'Firefox',
    FIREFOX,
    () => inBrowser(FIREFOX, ['--headless', '--no-remote', '--profile', profile('firefox')]),
  ],
  ['JavaScriptCore (Safari)', JSC, () => run(JSC, [bundle])],
];

let failed = false;
const reference = await run(process.execPath, [bundle]);
console.log(`Node ${process.version}: ${reference.length} checkpoints (reference)`);
const compare = (name, lines) => {
  const first = reference.findIndex((line, i) => lines[i] !== line);
  if (first < 0 && lines.length === reference.length) {
    console.log(`${name}: identical`);
  } else {
    failed = true;
    const count = reference.filter((line, i) => lines[i] !== line).length;
    console.log(
      `${name}: ${count} checkpoints DIFFER, the first: ${reference[first]} / ${lines[first]}`,
    );
  }
};
for (const [name, path, start] of engines) {
  if (!existsSync(path)) {
    console.log(`${name}: not installed, skipped`);
    continue;
  }
  try {
    compare(name, await start());
  } catch (error) {
    failed = true;
    console.log(`${name}: did not run: ${error.message}`);
  }
}
if (serve) {
  console.log(`Open ${url} in any browser on this machine (Ctrl+C to stop).`);
  received = ({ agent, lines }) => compare(agent, lines);
} else {
  server.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  process.exitCode = failed ? 1 : 0;
}
