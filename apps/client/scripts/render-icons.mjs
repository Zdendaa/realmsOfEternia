#!/usr/bin/env node
/**
 * Renders the menu icons (buildings, units, items) from the game's models into
 * public/assets/icons/. Run it after adding a building or changing a model:
 *
 *   npx pnpm@10 icons
 *
 * It serves `icons.html` with Vite and opens it in a headless, muted Chrome, which sends
 * every picture back. Both are closed at the end. Chrome elsewhere: set CHROME_PATH.
 */
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { text } from 'node:stream/consumers';
import { setTimeout as delay } from 'node:timers/promises';
import { URL } from 'node:url';
import { createServer } from 'vite';

const CHROME =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TIMEOUT_MS = 180_000;
const root = join(import.meta.dirname, '..');
const target = join(root, 'public/assets/icons');
const PNG = 'data:image/png;base64,';

const pictures = new Map();
const finished = Promise.withResolvers();

/** Takes what the page sends: POST /icons/<name>, /icons/done or /icons/failed. */
const receiver = {
  name: 'icon-receiver',
  configureServer(server) {
    server.middlewares.use('/icons', async (request, response, next) => {
      if (request.method !== 'POST') return next();
      const name = (request.url ?? '').slice(1);
      const body = await text(request);
      if (name === 'done') finished.resolve();
      else if (name === 'failed') finished.reject(new Error(body));
      else if (/^[a-z]+\/\w+$/i.test(name) && body.startsWith(PNG)) {
        pictures.set(name, Buffer.from(body.slice(PNG.length), 'base64'));
      }
      response.end();
    });
  },
};

const profile = mkdtempSync(join(tmpdir(), 'roe-icons-'));
const server = await createServer({
  root,
  // Its own dependency cache: a dev server may be running.
  cacheDir: join(profile, 'vite'),
  optimizeDeps: { entries: ['icons.html'] },
  server: { port: 5190, hmr: false, watch: null },
  plugins: [receiver],
});
let chrome;
try {
  await server.listen();
  const url = new URL('icons.html', server.resolvedUrls?.local[0]).href;
  const flags = ['--headless=new', '--use-angle=metal', '--mute-audio', '--no-first-run'];
  chrome = spawn(CHROME, [...flags, `--user-data-dir=${join(profile, 'chrome')}`, url], {
    stdio: 'ignore',
  });
  chrome.on('error', finished.reject);
  await Promise.race([
    finished.promise,
    delay(TIMEOUT_MS, undefined, { ref: false }).then(() => {
      throw new Error(`No answer from the page after ${TIMEOUT_MS / 1000} s`);
    }),
  ]);
  // Only now, so a failed run leaves the old icons alone.
  rmSync(target, { recursive: true, force: true });
  for (const [name, png] of pictures) {
    const file = join(target, `${name}.png`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, png);
  }
  const bytes = [...pictures.values()].reduce((sum, png) => sum + png.length, 0);
  process.stdout.write(`${pictures.size} icons, ${Math.round(bytes / 1024)} kB\n`);
} finally {
  if (chrome?.pid && chrome.exitCode === null) {
    chrome.kill();
    await once(chrome, 'exit');
  }
  await server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
