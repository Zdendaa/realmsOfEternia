// Renders the cursor SVGs to PNGs: <name>.png (32 px) and <name>@2x.png (64 px), which
// cursors.css offers through image-set. Run after editing a cursor SVG:
//   node scripts/render-cursors.mjs
// Needs Google Chrome (CHROME=<path> to override); no other dependencies.
/* global process, console, Buffer, fetch, WebSocket, URL */
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../apps/client/src/ui/cursors/', import.meta.url));
const chromePath =
  process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const profile = await mkdtemp(join(tmpdir(), 'roe-cursors-'));
const chrome = spawn(chromePath, [
  '--headless=new',
  '--mute-audio',
  '--remote-debugging-port=0',
  `--user-data-dir=${profile}`,
  'about:blank',
]);

try {
  const port = await new Promise((resolve, reject) => {
    chrome.on('error', reject);
    chrome.stderr.on('data', (data) => {
      const found = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(String(data));
      if (found) resolve(found[1]);
    });
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const socket = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  let id = 0;
  const evaluate = (expression) =>
    new Promise((resolve, reject) => {
      const call = ++id;
      socket.addEventListener('message', function onMessage(event) {
        const message = JSON.parse(event.data);
        if (message.id !== call) return;
        socket.removeEventListener('message', onMessage);
        const { result, exceptionDetails } = message.result;
        if (exceptionDetails) reject(new Error(exceptionDetails.text));
        else resolve(result.value);
      });
      socket.send(
        JSON.stringify({
          id: call,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      );
    });

  for (const file of (await readdir(dir)).filter((name) => name.endsWith('.svg')).sort()) {
    const svg = (await readFile(join(dir, file))).toString('base64');
    for (const [suffix, size] of [
      ['', 32],
      ['@2x', 64],
    ]) {
      // The SVG's own size is set to the target, so it is rasterized there, not resampled.
      const png = await evaluate(`(async () => {
        const source = atob('${svg}').replace('width="64" height="64"', 'width="${size}" height="${size}"');
        const image = new Image();
        image.src = 'data:image/svg+xml;base64,' + btoa(source);
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = ${size};
        canvas.getContext('2d').drawImage(image, 0, 0);
        return canvas.toDataURL('image/png').split(',')[1];
      })()`);
      await writeFile(join(dir, file.replace('.svg', `${suffix}.png`)), Buffer.from(png, 'base64'));
    }
    console.log(file);
  }
  socket.close();
} finally {
  const closed = new Promise((resolve) => chrome.once('close', resolve));
  chrome.kill();
  await closed;
  await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
