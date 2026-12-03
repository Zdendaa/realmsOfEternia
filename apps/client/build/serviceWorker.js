/* global self, caches, fetch, URL, Request */

/**
 * Keeps the whole game in the browser, so it opens without a connection. Only used by the
 * production build; `gameFiles.ts` puts the list before it: every file and the hash of its content.
 */
const FILES = self.GAME_FILES;
const CACHE = 'realms-of-eternia';
/** How many files are downloaded at once. */
const AT_ONCE = 6;

const urlOf = (file) => new URL(file, self.registration.scope).href;
/** A file is kept under its content, so an update downloads only what changed. */
const keyOf = (file) => `${urlOf(file)}?content=${FILES[file]}`;

async function download() {
  const cache = await caches.open(CACHE);
  const waiting = Object.keys(FILES);
  const next = async () => {
    for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
      if (await cache.match(keyOf(file))) continue;
      const response = await fetch(new Request(urlOf(file), { cache: 'no-cache' }));
      if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
      await cache.put(keyOf(file), response);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  // A running match needs no more files, so the new version can take over at once.
  await self.skipWaiting();
}

async function dropOld() {
  const cache = await caches.open(CACHE);
  const current = new Set(Object.keys(FILES).map(keyOf));
  const old = (await cache.keys()).filter((request) => !current.has(request.url));
  await Promise.all(old.map((request) => cache.delete(request)));
}

async function answer(request, file) {
  const cache = await caches.open(CACHE);
  return (await cache.match(keyOf(file))) ?? fetch(request);
}

self.addEventListener('install', (event) => event.waitUntil(download()));
self.addEventListener('activate', (event) => event.waitUntil(dropOld()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || origin !== scope.origin) return;
  const path = decodeURIComponent(pathname.slice(scope.pathname.length));
  const file = path === '' ? 'index.html' : path;
  if (Object.hasOwn(FILES, file)) event.respondWith(answer(request, file));
});
