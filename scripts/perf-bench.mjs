#!/usr/bin/env node
// Node code, plus functions sent into the page (window, document…).
/* global process, console, Buffer, fetch, WebSocket, setTimeout, clearTimeout, window, document, performance, HTMLCanvasElement */
/**
 * Frame-time benchmark: an AI-against-AI match on a fixed seed, measured at fixed game times
 * from fixed camera poses, in headless Chrome on this machine's GPU (muted, no frame cap).
 * Writes JSON with frame time (mean, p95, max), JavaScript time per frame, render time, GPU
 * time (WebGL timer queries), draw calls, triangles, simulation ticks and scene counts.
 *
 *   node scripts/perf-bench.mjs --url http://localhost:5173 [options]
 *
 *   --url <base>          a running dev server or `vite preview` (required)
 *   --maps a,b            skirmish map ids (default: skirmish,shrine-isles)
 *   --times 0,2,5,10      game minutes to measure at (default)
 *   --poses a,b           home, home-far, center-far (default: all three)
 *   --record <ms>         frames recorded per pose (default 4000), after --warmup <ms> (1000)
 *   --seed <n>            match seed (default 1)
 *   --passive             no `bench` parameter: seat 0 is an idle human (for older commits,
 *                         which lack it); the other seats are computer players either way
 *   --profile             after each measurement, a CPU profile and a trace of the same pose,
 *                         split into simulation, React, Zustand, frame callbacks, render,
 *                         interface, layout and paint, garbage collection (dev servers only:
 *                         it sorts code by its source file)
 *   --uploads             also list the buffer attributes uploaded again in every frame
 *   --calls               also count the draw calls by pass and by what they draw
 *   --off a,b             take things out of the scene first: shadows, forest, shadow-forest,
 *                         units (to see what each costs)
 *   --ff-profile          CPU-profile the fast-forwards too (simulation hot spots per tick)
 *   --shots <dir>         also save a screenshot of every pose there (to compare the look)
 *   --dpr <n>            device pixel ratio (default 2, a Retina screen), --size 1440x900
 *   --out <file.json>     where to write the results (default: printed only)
 *   --label <text>        stored with the results (e.g. a commit)
 *   --chrome <path>       Chrome binary (default: /Applications/Google Chrome.app/…)
 *
 * Each map runs in its own browser with a fresh profile in a temp folder, closed after it.
 * Long runs heat the machine: keep them short and compare runs made the same way.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const args = parseArgs(process.argv.slice(2));
const BASE = args.url;
if (!BASE) {
  console.error('usage: node scripts/perf-bench.mjs --url http://localhost:5173 [--out x.json]');
  process.exit(2);
}
const MAPS = (args.maps ?? 'skirmish,shrine-isles').split(',');
const TIMES = (args.times ?? '0,2,5,10').split(',').map(Number);
const POSES = (args.poses ?? 'home,home-far,center-far').split(',');
const RECORD_MS = Number(args.record ?? 4000);
const WARMUP_MS = Number(args.warmup ?? 1000);
const SEED = Number(args.seed ?? 1);
const DPR = Number(args.dpr ?? 2);
const [WIDTH, HEIGHT] = (args.size ?? '1440x900').split('x').map(Number);
const CHROME = args.chrome ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9300 + (process.pid % 500);
const TICKS_PER_MINUTE = 600;
/** Longest wait for one DevTools reply (fast-forwards and profiles take a while). */
const CDP_TIMEOUT_MS = 180_000;

function parseArgs(list) {
  const out = {};
  for (let i = 0; i < list.length; i++) {
    const key = list[i].replace(/^--/, '');
    const next = list[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else out[key] = list[++i];
  }
  return out;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------------------
// In the page, before any of the game's scripts: frame timing, JavaScript time per frame,
// GPU time per frame. Installed with Page.addScriptToEvaluateOnNewDocument.
// ---------------------------------------------------------------------------------------
function pageProbe() {
  const bench = {
    recording: false,
    frames: [],
    current: { js: 0, renderMs: 0, calls: 0, triangles: 0, passes: 0, ticks: 0, tickMs: 0 },
    gpu: [],
    tickTimes: [],
  };
  window.__bench = bench;
  // The game loads hundreds of files; keep every entry so scripts can find module URLs.
  performance.setResourceTimingBufferSize(100000);

  // GPU time: a timer query from the first rAF callback of a frame to the end of the
  // callback that rendered (so the GPU's idle wait for the next frame is not counted).
  const contexts = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...a) {
    const context = getContext.apply(this, a);
    if (a[0] === 'webgl2' && context && !contexts.some((c) => c.gl === context)) {
      const ext = context.getExtension('EXT_disjoint_timer_query_webgl2');
      contexts.push({ gl: context, ext, running: null, waiting: [] });
    }
    return context;
  };
  const mainContext = () => {
    let best = null;
    for (const c of contexts) {
      const canvas = c.gl.canvas;
      if (!canvas.isConnected) continue;
      if (!best || canvas.width * canvas.height > best.gl.canvas.width * best.gl.canvas.height)
        best = c;
    }
    return best;
  };
  const collectGpu = (c) => {
    const { gl, ext } = c;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (c.waiting.length) {
      const q = c.waiting[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT);
      gl.deleteQuery(q);
      c.waiting.shift();
      if (!disjoint && bench.recording) bench.gpu.push(ns / 1e6);
    }
  };

  const raf = window.requestAnimationFrame.bind(window);
  let last = 0;
  let timed = null;
  const frame = (now) => {
    raf(frame);
    if (bench.recording && last) bench.frames.push({ interval: now - last, ...bench.current });
    bench.current = { js: 0, renderMs: 0, calls: 0, triangles: 0, passes: 0, ticks: 0, tickMs: 0 };
    last = now;
    const c = mainContext();
    if (c && c.ext) {
      collectGpu(c);
      if (!c.running) {
        c.running = c.gl.createQuery();
        c.gl.beginQuery(c.ext.TIME_ELAPSED_EXT, c.running);
        timed = c;
      }
    }
  };
  raf(frame);
  // Ends the frame's GPU timing right after the callback that drew it (the game's render
  // loop), so the query spans exactly one frame's commands.
  const endGpu = () => {
    const c = timed;
    if (!c?.running) return;
    c.gl.endQuery(c.ext.TIME_ELAPSED_EXT);
    c.waiting.push(c.running);
    c.running = null;
    timed = null;
  };
  // JavaScript time inside every other rAF callback (the game's render loop among them).
  window.requestAnimationFrame = (callback) =>
    raf((t) => {
      const started = performance.now();
      const passes = bench.current.passes;
      try {
        callback(t);
      } finally {
        bench.current.js += performance.now() - started;
        if (bench.current.passes > passes) endGpu();
      }
    });
}

// ---------------------------------------------------------------------------------------
// In the page, once the game runs: handles to the store and the renderer, timing wrappers.
// ---------------------------------------------------------------------------------------
async function attachGame() {
  const bench = window.__bench;
  let handles = window.__roeBench;
  if (!handles?.store || !handles?.three) {
    // Older commits (dev server only): the store from its source module, the renderer from
    // the React Three Fiber root of the game's canvas.
    const store = (await import('/src/state/gameStore.ts')).useGameStore;
    const fiberUrl =
      performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .find((n) => n.includes('@react-three_fiber.js')) ??
      // The exact (versioned) URL the game imports, from its own transformed source.
      (await (await fetch('/src/render/GameCanvas.tsx')).text()).match(
        /\/node_modules\/\.vite\/deps\/@react-three_fiber\.js\?v=[\w]+/,
      )?.[0];
    const fiber = await import(fiberUrl);
    // The root of the biggest canvas React Three Fiber draws into (the game's view).
    const root = [...fiber._roots.entries()].sort(
      ([a], [c]) => c.width * c.height - a.width * a.height,
    )[0]?.[1];
    if (!root) throw new Error('no React Three Fiber root yet');
    handles = { store, three: () => root.store.getState() };
    window.__roeBench = handles;
  }
  const { store, three } = handles;
  const advance = store.getState().advance;
  store.setState({
    advance: () => {
      // Held: only the benchmark's own fast-forward moves the game (exact tick replays).
      if (bench.hold) return;
      const started = performance.now();
      advance();
      const ms = performance.now() - started;
      bench.current.ticks += 1;
      bench.current.tickMs += ms;
      if (bench.recording) bench.tickTimes.push(ms);
    },
  });
  // Fast-forward, timing every tick (the store's own advance: simulation, store update and
  // event publishing; React renders once at the end of each batch).
  bench.ffTicks = [];
  bench.fastForward = (ticks) => {
    for (let i = 0; i < ticks; i++) {
      const started = performance.now();
      advance();
      bench.ffTicks.push([store.getState().state.tick, performance.now() - started]);
    }
    return store.getState().state.tick;
  };
  const { gl } = three();
  const render = gl.render;
  gl.render = function (...a) {
    const started = performance.now();
    render.apply(this, a);
    bench.current.renderMs += performance.now() - started;
    bench.current.calls += this.info.render.calls;
    bench.current.triangles += this.info.render.triangles;
    bench.current.passes += 1;
  };
  return store.getState().state.tick;
}

/**
 * Takes one thing out of the drawn scene at runtime, to see what it costs: `shadows` (the
 * sun casts none), `forest` (every mesh with the Forest pack's material: trees, boulders),
 * `units` (the instanced characters), or `shadow-forest` (forest meshes cast no shadow).
 * Re-applied before each pose, since the game adds meshes as it runs.
 */
function switchOff(list) {
  const { three } = window.__roeBench;
  const { scene } = three();
  const done = [];
  for (const what of list) {
    scene.traverse((o) => {
      if (what === 'shadows' && o.isLight && o.castShadow) {
        o.castShadow = false;
        done.push(what);
      }
      const forest = o.isMesh && [o.material].flat().some((m) => m?.name === 'forest');
      if (what === 'forest' && forest && o.visible) {
        o.visible = false;
        done.push(what);
      }
      if (what === 'shadow-forest' && forest && o.castShadow) {
        o.castShadow = false;
        done.push(what);
      }
      const unit = o.isInstancedMesh && o.geometry?.attributes.aAnim;
      if (what === 'units' && unit && o.visible) {
        o.layers.disableAll();
        done.push(what);
      }
    });
  }
  return done.length;
}

function setPose(name) {
  const { store, three } = window.__roeBench;
  const { state, heights } = store.getState();
  const { camera, controls } = three();
  const hall =
    state.buildings.find((b) => b.ownerId === 'local' && b.type === 'townHall') ??
    state.buildings.find((b) => b.ownerId === 'local');
  const home = hall ? { x: hall.x, z: hall.z } : { x: 0, z: 0 };
  const at = name === 'center-far' ? { x: 0, z: 0 } : home;
  // The default view's direction (25, 42, 25 from the focus): 55 units, or the zoom limit.
  const distance = name === 'home' ? Math.hypot(25, 42, 25) : (controls.maxDistance ?? 120);
  const dir = { x: 25, y: 42, z: 25 };
  const len = Math.hypot(dir.x, dir.y, dir.z);
  const y = heights.getHeightAt(at.x, at.z);
  controls.target.set(at.x, y, at.z);
  camera.position.set(
    at.x + (dir.x / len) * distance,
    y + (dir.y / len) * distance,
    at.z + (dir.z / len) * distance,
  );
  camera.lookAt(controls.target);
  controls.update();
  return { x: at.x, z: at.z, distance: Math.round(distance) };
}

/**
 * Which buffer attributes are uploaded again during `ms`: version changes and bytes. An
 * attribute with update ranges uploads only those, but three.js clears them after the upload,
 * so such rows count the whole buffer (an upper bound).
 */
async function watchUploads(ms) {
  const { three } = window.__roeBench;
  const { scene } = three();
  const pathOf = (o) => {
    const names = [];
    for (let x = o; x && names.length < 4; x = x.parent) names.push(x.name || x.type);
    return names.join(' < ');
  };
  const collect = () => {
    const list = [];
    scene.traverse((o) => {
      if (o.geometry) {
        for (const [k, a] of Object.entries(o.geometry.attributes)) list.push([o, k, a]);
      }
      if (o.isInstancedMesh) {
        list.push([o, 'instanceMatrix', o.instanceMatrix]);
        if (o.instanceColor) list.push([o, 'instanceColor', o.instanceColor]);
      }
    });
    return list;
  };
  const before = new Map(collect().map(([, , a]) => [a, a.version ?? a.data?.version ?? 0]));
  const start = performance.now();
  let frames = 0;
  await new Promise((resolve) => {
    const step = () => {
      frames++;
      if (performance.now() - start >= ms) resolve();
      else window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  });
  const rows = [];
  const counted = new Set();
  for (const [o, k, a] of collect()) {
    if (counted.has(a)) continue;
    counted.add(a);
    const changes = (a.version ?? a.data?.version ?? 0) - (before.get(a) ?? 0);
    if (changes <= 0) continue;
    const bytes = (a.array ?? a.data?.array)?.byteLength ?? 0;
    rows.push({
      object: pathOf(o),
      attribute: k,
      count: o.isInstancedMesh ? o.count : null,
      bytes,
      changesPerFrame: Math.round((changes / frames) * 100) / 100,
      // Kilobytes, not rounded away: many small buffers add up.
      kbPerFrame: Math.round(((bytes * changes) / frames / 1024) * 10) / 10,
      ranges: a.updateRanges?.length ?? 0,
    });
  }
  rows.sort((x, y) => y.kbPerFrame - x.kbPerFrame);
  const kb = rows.reduce((sum, r) => sum + r.kbPerFrame, 0);
  const instanced = new Set();
  scene.traverseVisible((o) => o.isInstancedMesh && instanced.add(o));
  const idle = [...instanced].filter((o) => o.count === 0).length;
  return {
    frames,
    attributes: rows.length,
    mbPerFrame: Math.round((kb / 1024) * 100) / 100,
    instancedMeshes: instanced.size,
    emptyInstancedMeshes: idle,
    rows: rows.slice(0, 40),
  };
}

/**
 * Every draw call during `ms`, grouped by pass (shadow map or not) and by what was drawn:
 * the nearest named ancestor, the object type and the material type.
 */
async function watchCalls(ms) {
  const { three } = window.__roeBench;
  const { gl } = three();
  const groups = new Map();
  const labelOf = (object, material) => {
    let named = null;
    for (let x = object; x && !named; x = x.parent) named = x.name || null;
    const geometry = object.geometry;
    const vertices = geometry?.index?.count ?? geometry?.attributes.position?.count ?? 0;
    return `${object.type}${object.isInstancedMesh ? `` : ''} ${material.type}${material.name ? `(${material.name})` : ''} ${named ?? ''} v${vertices}`;
  };
  const direct = gl.renderBufferDirect;
  let frames = 0;
  gl.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const pass = scene === null ? 'shadow' : 'main';
    const key = `${pass} | ${labelOf(object, material)}`;
    const g = groups.get(key) ?? { calls: 0, instances: 0 };
    g.calls++;
    g.instances += object.isInstancedMesh ? object.count : 1;
    groups.set(key, g);
    return direct.call(this, camera, scene, geometry, material, object, group);
  };
  const start = performance.now();
  await new Promise((resolve) => {
    const step = () => {
      frames++;
      if (performance.now() - start >= ms) resolve();
      else window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  });
  gl.renderBufferDirect = direct;
  const rows = [...groups].map(([key, g]) => ({
    key,
    callsPerFrame: Math.round((g.calls / frames) * 10) / 10,
    instancesPerCall: Math.round((g.instances / g.calls) * 10) / 10,
  }));
  rows.sort((a, b) => b.callsPerFrame - a.callsPerFrame);
  const total = (pass) =>
    Math.round(rows.filter((r) => r.key.startsWith(pass)).reduce((s, r) => s + r.callsPerFrame, 0));
  return { frames, main: total('main'), shadow: total('shadow'), rows: rows.slice(0, 60) };
}

/** The fast-forward's tick times so far, summed up, and cleared. */
function fastForwardStats() {
  const b = window.__bench;
  const ms = b.ffTicks.map(([, t]) => t).sort((a, c) => a - c);
  const r = (v) => Math.round(v * 100) / 100;
  const at = (p) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(p * ms.length))] : 0);
  const slowest = [...b.ffTicks].sort((a, c) => c[1] - a[1]).slice(0, 10);
  b.ffTicks = [];
  return {
    ticks: ms.length,
    mean: r(ms.reduce((a, c) => a + c, 0) / Math.max(1, ms.length)),
    p50: r(at(0.5)),
    p99: r(at(0.99)),
    max: r(ms.at(-1) ?? 0),
    over16: ms.filter((t) => t > 16).length,
    over50: ms.filter((t) => t > 50).length,
    slowest: slowest.map(([tick, t]) => ({ tick, ms: r(t) })),
  };
}

function startRecording() {
  const b = window.__bench;
  b.frames = [];
  b.gpu = [];
  b.tickTimes = [];
  b.recording = true;
}

function stopRecording() {
  const b = window.__bench;
  b.recording = false;
  const { store, three } = window.__roeBench;
  const { state } = store.getState();
  const { gl, scene, size, viewport } = three();
  const f = b.frames;
  const pick = (k) => f.map((x) => x[k]);
  const sorted = (v) => [...v].sort((a, c) => a - c);
  const pct = (v, p) =>
    v.length ? sorted(v)[Math.min(v.length - 1, Math.floor(p * v.length))] : 0;
  const mean = (v) => (v.length ? v.reduce((a, c) => a + c, 0) / v.length : 0);
  const r = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  const intervals = pick('interval');
  const counts = { objects: 0, meshes: 0, instanced: 0, instances: 0, skinned: 0 };
  scene.traverseVisible((o) => {
    counts.objects++;
    if (o.isInstancedMesh) {
      counts.instanced++;
      counts.instances += o.count;
    } else if (o.isSkinnedMesh) counts.skinned++;
    else if (o.isMesh) counts.meshes++;
  });
  const units = Object.keys(state.units ?? {}).length || (state.units?.length ?? 0);
  return {
    frames: f.length,
    frameMean: r(mean(intervals)),
    frameP50: r(pct(intervals, 0.5)),
    frameP95: r(pct(intervals, 0.95)),
    frameP99: r(pct(intervals, 0.99)),
    frameMax: r(Math.max(0, ...intervals)),
    // Frames that ran a simulation tick against those that didn't.
    tickFrames: f.filter((x) => x.ticks > 0).length,
    tickFrameMean: r(mean(f.filter((x) => x.ticks > 0).map((x) => x.interval))),
    plainFrameMean: r(mean(f.filter((x) => x.ticks === 0).map((x) => x.interval))),
    plainFrameP95: r(
      pct(
        f.filter((x) => x.ticks === 0).map((x) => x.interval),
        0.95,
      ),
    ),
    // How the interval is spread: share of frames per 2 ms bucket.
    histogram: Object.fromEntries(
      [2, 4, 6, 8, 10, 12, 14, 16, 20, 33, 1000].map((top, i, all) => [
        `<${top}`,
        Math.round(
          (intervals.filter((v) => v >= (all[i - 1] ?? 0) && v < top).length /
            Math.max(1, intervals.length)) *
            100,
        ),
      ]),
    ),
    over16: intervals.filter((v) => v > 16.7).length,
    over33: intervals.filter((v) => v > 33.4).length,
    jsMean: r(mean(pick('js'))),
    jsP95: r(pct(pick('js'), 0.95)),
    renderMean: r(mean(pick('renderMs'))),
    gpuMean: r(mean(b.gpu)),
    gpuP95: r(pct(b.gpu, 0.95)),
    gpuSamples: b.gpu.length,
    tickCount: b.tickTimes.length,
    tickMean: r(mean(b.tickTimes)),
    tickP95: r(pct(b.tickTimes, 0.95)),
    tickMax: r(Math.max(0, ...b.tickTimes)),
    callsMean: Math.round(mean(pick('calls'))),
    trianglesMean: Math.round(mean(pick('triangles'))),
    passes: Math.round(mean(pick('passes'))),
    scene: counts,
    geometries: gl.info.memory.geometries,
    textures: gl.info.memory.textures,
    programs: gl.info.programs?.length ?? 0,
    heapMb: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 2 ** 20) : null,
    units,
    buildings: state.buildings.length,
    tick: state.tick,
    canvas: `${gl.domElement.width}x${gl.domElement.height}`,
    dpr: viewport?.dpr ?? null,
    cssSize: `${size.width}x${size.height}`,
  };
}

// ---------------------------------------------------------------------------------------
// CDP plumbing.
// ---------------------------------------------------------------------------------------
async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(`${data.error.message}`));
      else resolve(data.result);
    } else if (data.method) {
      for (const fn of listeners.get(data.method) ?? []) fn(data.params);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const msgId = ++id;
      // A reply that never comes would hang the whole run: fail loudly instead.
      const timer = setTimeout(() => {
        pending.delete(msgId);
        reject(new Error(`${method} got no reply in ${CDP_TIMEOUT_MS / 1000} s`));
      }, CDP_TIMEOUT_MS);
      pending.set(msgId, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };
  return { send, on, close: () => ws.close() };
}

async function evaluate(cdp, fn, ...fnArgs) {
  const expression = `(${fn.toString()})(...${JSON.stringify(fnArgs)})`;
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) {
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  }
  return result.value;
}

/**
 * A screenshot of the page as it is. Headless Chrome sometimes never answers one (seen
 * with frames uncapped): skipped with a warning after 20 s, the measurement goes on.
 */
async function saveShot(cdp, file) {
  mkdirSync(dirname(file), { recursive: true });
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('no screenshot in 20 s')), 20_000),
  );
  try {
    const shot = cdp.send('Page.captureScreenshot', { format: 'png' });
    // Its late failure, once given up on, must not end the run.
    shot.catch(() => {});
    const { data } = await Promise.race([shot, timeout]);
    writeFileSync(file, Buffer.from(data, 'base64'));
  } catch (error) {
    console.warn(`  ${file}: ${error.message}`);
  }
}

async function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'roe-bench-'));
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--use-angle=metal',
      '--mute-audio',
      '--disable-gpu-vsync',
      '--disable-frame-rate-limit',
      '--enable-precise-memory-info',
      `--force-device-scale-factor=${DPR}`,
      `--window-size=${WIDTH},${HEIGHT}`,
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return { chrome, profile, wsUrl: page.webSocketDebuggerUrl };
    } catch {
      /* not up yet */
    }
    await sleep(100);
  }
  chrome.kill('SIGKILL');
  throw new Error('Chrome did not start');
}

// ---------------------------------------------------------------------------------------
// CPU profile and trace: where the main thread's time goes.
// ---------------------------------------------------------------------------------------
const TAGS = [
  [(u) => u.includes('/packages/sim/'), 'sim'],
  [(u) => u.includes('/src/render/') || u.includes('/src/world/'), 'frame'],
  [(u) => u.includes('/src/ui/'), 'interface'],
  [(u) => u.includes('/src/audio/') || u.includes('/src/combat/'), 'audio'],
  [(u) => /zustand/.test(u), 'zustand'],
  [(u) => /react-dom|scheduler|react-reconciler|chunk-.*\.js/.test(u) && !/three/.test(u), 'react'],
];

function tagOf(callFrame) {
  const url = callFrame.url ?? '';
  if (/three/.test(url) && !/fiber|drei/.test(url) && callFrame.functionName === 'render')
    return 'render';
  for (const [test, tag] of TAGS) if (test(url)) return tag;
  return null;
}

/** The category a node's own time goes to, given its caller's. */
function contextOf(parent, tag) {
  if (!tag) return parent;
  if (tag === 'sim') return 'sim';
  if (parent === 'sim' || parent === 'render') return parent;
  if (tag === 'render') return 'render';
  if (parent === 'zustand' || parent === 'react') return parent;
  if (tag === 'zustand' || tag === 'react') return tag;
  if (parent === 'frame' || parent === 'interface' || parent === 'audio') return parent;
  return tag;
}

function splitProfile(profile) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  for (let i = 0; i < profile.samples.length; i++) {
    const id = profile.samples[i];
    self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
  }
  const totals = {};
  const add = (k, v) => (totals[k] = (totals[k] ?? 0) + v);
  const root = profile.nodes[0];
  const walk = (node, ctx) => {
    const name = node.callFrame.functionName;
    let mine;
    if (name === '(garbage collector)') mine = 'gc';
    else if (name === '(idle)') mine = 'idle';
    else if (name === '(program)') mine = 'browser';
    else mine = contextOf(ctx, tagOf(node.callFrame));
    const t = self.get(node.id) ?? 0;
    if (t) add(mine ?? 'other-js', t);
    for (const child of node.children ?? []) walk(nodes.get(child), mine);
  };
  walk(root, null);
  // The functions with the most own time, to see inside each category.
  const byFunction = new Map();
  for (const node of profile.nodes) {
    const t = self.get(node.id);
    if (!t) continue;
    const file = (node.callFrame.url ?? '').split('?')[0].split('/').pop() || '(native)';
    const key = `${node.callFrame.functionName || '(anonymous)'} ${file}:${node.callFrame.lineNumber + 1}`;
    byFunction.set(key, (byFunction.get(key) ?? 0) + t);
  }
  // GPU uploads: charged to the nearest game source file that led to them.
  const parents = new Map();
  for (const node of profile.nodes) for (const c of node.children ?? []) parents.set(c, node.id);
  const uploads = new Map();
  for (const node of profile.nodes) {
    const t = self.get(node.id);
    if (!t || !/bufferSubData|bufferData|texSubImage|texImage/.test(node.callFrame.functionName))
      continue;
    let up = parents.get(node.id);
    let label = '(unknown)';
    while (up !== undefined) {
      const cf = nodes.get(up).callFrame;
      if (/\/src\//.test(cf.url ?? '')) {
        label = `${node.callFrame.functionName} ← ${cf.functionName || '(anonymous)'} ${cf.url.split('?')[0].split('/src/').pop()}:${cf.lineNumber + 1}`;
        break;
      }
      up = parents.get(up);
    }
    uploads.set(label, (uploads.get(label) ?? 0) + t);
  }
  for (const [k, v] of uploads) byFunction.set(`UPLOAD ${k}`, v);
  const top = [...byFunction].sort((a, b) => b[1] - a[1]).slice(0, 40);
  return { totals, top };
}

const TRACE_NAMES = {
  UpdateLayoutTree: 'style',
  Layout: 'layout',
  PrePaint: 'paint',
  Paint: 'paint',
  Layerize: 'paint',
  Commit: 'paint',
  MinorGC: 'gc',
  MajorGC: 'gc',
  'V8.GC_SCAVENGER': 'gc',
  'V8.GC_MARK_COMPACTOR': 'gc',
  'V8.GCScavenger': 'gc',
};

function splitTrace(events) {
  const main = events.find(
    (e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && e.ph === 'M',
  );
  const busy = {};
  let tasks = 0;
  let longTasks = 0;
  for (const e of events) {
    if (!main || e.pid !== main.pid || e.tid !== main.tid || e.ph !== 'X') continue;
    const ms = (e.dur ?? 0) / 1000;
    if (e.name === 'RunTask') {
      tasks += ms;
      if (ms > 50) longTasks++;
    }
    const k = TRACE_NAMES[e.name];
    if (k) busy[k] = (busy[k] ?? 0) + ms;
  }
  return { ...busy, mainThreadBusy: tasks, longTasks };
}

async function profilePose(cdp, ms) {
  const chunks = [];
  cdp.on('Tracing.dataCollected', (p) => chunks.push(...p.value));
  const done = new Promise((resolve) => cdp.on('Tracing.tracingComplete', resolve));
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Tracing.start', {
    traceConfig: {
      includedCategories: ['devtools.timeline', 'v8', 'blink', '__metadata'],
      excludedCategories: ['*'],
    },
    transferMode: 'ReportEvents',
  });
  await cdp.send('Profiler.start');
  await evaluate(cdp, startRecording);
  await sleep(ms);
  const summary = await evaluate(cdp, stopRecording);
  const { profile } = await cdp.send('Profiler.stop');
  await cdp.send('Tracing.end');
  await done;
  const frames = summary.frames || 1;
  const js = splitProfile(profile);
  const perFrame = (totals) =>
    Object.fromEntries(
      Object.entries(totals).map(([k, v]) => [k, Math.round((v / frames) * 100) / 100]),
    );
  return {
    frames,
    frameMean: summary.frameMean,
    jsPerFrame: perFrame(js.totals),
    topPerFrame: perFrame(Object.fromEntries(js.top)),
    tracePerFrame: perFrame(splitTrace(chunks)),
  };
}

// ---------------------------------------------------------------------------------------
/**
 * `--profile-ticks 11923,14993`: the simulation is deterministic, so a slow tick seen in a
 * fast-forward comes again at the same tick with the same seed. Fast-forwards to just
 * before each, then times and CPU-profiles a few ticks one by one.
 */
async function profileTicks(cdp) {
  await evaluate(cdp, () => {
    window.__bench.hold = true;
  });
  const wanted = String(args['profile-ticks'])
    .split(',')
    .map(Number)
    .sort((a, b) => a - b);
  const out = [];
  for (const target of wanted) {
    let tick = await evaluate(cdp, () => window.__roeBench.store.getState().state.tick);
    while (tick < target - 2) {
      tick = await evaluate(
        cdp,
        (n) => window.__bench.fastForward(n),
        Math.min(300, target - 2 - tick),
      );
    }
    await evaluate(cdp, fastForwardStats);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 50 });
    await cdp.send('Profiler.start');
    await evaluate(cdp, (n) => window.__bench.fastForward(n), 4);
    const { profile } = await cdp.send('Profiler.stop');
    const stats = await evaluate(cdp, fastForwardStats);
    const js = splitProfile(profile);
    out.push({
      around: target,
      ticks: stats.slowest,
      categories: Object.fromEntries(
        Object.entries(js.totals).map(([k, v]) => [k, Math.round(v * 100) / 100]),
      ),
      top: Object.fromEntries(js.top.slice(0, 25).map(([k, v]) => [k, Math.round(v * 100) / 100])),
    });
    console.log(`  around tick ${target}: ${JSON.stringify(stats.slowest.slice(0, 4))}`);
  }
  return out;
}

async function runMap(cdp, map) {
  const query = `?map=${map}&teams=1,2,3,4&seed=${SEED}${args.passive ? '' : '&bench=1'}`;
  const errors = [];
  cdp.on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.text ?? 'exception'));
  await cdp.send('Page.navigate', { url: `${BASE}/${query}` });
  // Wait for the match: the canvas, then the store's handles.
  let tick0 = null;
  let lastIssue = 'the page never finished loading';
  for (let i = 0; i < 600 && tick0 === null; i++) {
    await sleep(200);
    const ready = await evaluate(
      cdp,
      () =>
        !!document.querySelector('canvas') &&
        !!window.__bench &&
        document.readyState === 'complete',
    ).catch(() => false);
    if (!ready) continue;
    tick0 = await evaluate(cdp, attachGame).catch((error) => {
      lastIssue = error.message;
      return null;
    });
  }
  if (tick0 === null) throw new Error(`${map}: the game did not start (${lastIssue})`);
  await sleep(3000); // models and shaders settle
  if (args['profile-ticks']) return { tickProfiles: await profileTicks(cdp), errors };
  const results = [];
  const fastForwards = [];
  for (const minute of TIMES) {
    const target = minute * TICKS_PER_MINUTE;
    const now = await evaluate(cdp, () => window.__roeBench.store.getState().state.tick);
    if (target > now) {
      process.stdout.write(`  ${map}: fast-forward to ${minute} min… `);
      if (args['ff-profile']) {
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
        await cdp.send('Profiler.start');
      }
      let tick = now;
      while (tick < target) {
        tick = await evaluate(
          cdp,
          (n) => window.__bench.fastForward(n),
          Math.min(300, target - tick),
        );
      }
      console.log(`tick ${tick}`);
      const ff = { from: now, to: tick, ...(await evaluate(cdp, fastForwardStats)) };
      if (args['ff-profile']) {
        const { profile } = await cdp.send('Profiler.stop');
        const js = splitProfile(profile);
        const perTick = (v) => Math.round((v / Math.max(1, tick - now)) * 1000) / 1000;
        ff.msPerTick = Object.fromEntries(
          Object.entries(js.totals).map(([k, v]) => [k, perTick(v)]),
        );
        ff.topMsPerTick = Object.fromEntries(js.top.slice(0, 30).map(([k, v]) => [k, perTick(v)]));
      }
      fastForwards.push(ff);
      console.log(
        `    ticks: mean ${ff.mean} ms, p99 ${ff.p99}, max ${ff.max}; over 16 ms: ${ff.over16}, over 50 ms: ${ff.over50}`,
      );
      await sleep(1500);
    }
    for (const pose of POSES) {
      const at = await evaluate(cdp, setPose, pose);
      if (args.off) await evaluate(cdp, switchOff, String(args.off).split(','));
      await sleep(WARMUP_MS);
      await evaluate(cdp, startRecording);
      await sleep(RECORD_MS);
      const summary = await evaluate(cdp, stopRecording);
      const row = { map, minute, pose, at, ...summary };
      if (args.profile) row.profile = await profilePose(cdp, Math.min(RECORD_MS, 3000));
      if (args.uploads) row.uploads = await evaluate(cdp, watchUploads, 1000);
      if (args.calls) row.calls = await evaluate(cdp, watchCalls, 1000);
      results.push(row);
      console.log(
        `  ${map} ${String(minute).padStart(2)} min ${pose.padEnd(10)} frame ${summary.frameMean} ms` +
          ` (p95 ${summary.frameP95}, max ${summary.frameMax}) js ${summary.jsMean} gpu ${summary.gpuMean}` +
          ` calls ${summary.callsMean} tris ${(summary.trianglesMean / 1e6).toFixed(2)}M` +
          ` ticks ${summary.tickMean}/${summary.tickMax} ms units ${summary.units}`,
      );
      if (args.shots) await saveShot(cdp, join(args.shots, `${map}-${minute}-${pose}.png`));
    }
  }
  return { results, fastForwards, errors };
}

/** One map in a browser of its own, so one map's run can't slow the next. */
async function measureMap(map) {
  const { chrome, profile, wsUrl } = await launchChrome();
  try {
    const cdp = await connect(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setBypassServiceWorker', { bypass: true });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(${pageProbe.toString()})()`,
    });
    const result = await runMap(cdp, map);
    cdp.close();
    return result;
  } finally {
    chrome.kill('SIGTERM');
    await sleep(500);
    if (chrome.exitCode === null) chrome.kill('SIGKILL');
    rmSync(profile, { recursive: true, force: true });
  }
}

let exitCode = 0;
try {
  const output = {
    label: args.label ?? null,
    date: new Date().toISOString(),
    url: BASE,
    seed: SEED,
    passive: !!args.passive,
    dpr: DPR,
    window: `${WIDTH}x${HEIGHT}`,
    recordMs: RECORD_MS,
    maps: {},
  };
  for (const map of MAPS) output.maps[map] = await measureMap(map);
  const json = JSON.stringify(output, null, 2);
  if (args.out) writeFileSync(args.out, json);
  else console.log(json);
} catch (error) {
  console.error(error);
  exitCode = 1;
}
process.exit(exitCode);
