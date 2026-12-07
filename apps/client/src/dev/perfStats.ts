/**
 * Development: numbers for the F9 performance overlay, gathered as plain module data (never
 * React state). `PerfProbe` (inside the canvas) records frames, renders and the scene;
 * `timedTick` the simulation ticks; `countCommit` React commits. Only dev builds import
 * this module, so production carries none of it.
 */

/** Seconds of history the overlay sums up. */
const WINDOW_MS = 1000;

interface Sample {
  at: number;
  value: number;
}

/** Values of the last `WINDOW_MS`, oldest first. */
class Recent {
  private samples: Sample[] = [];
  add(value: number, at = performance.now()) {
    this.samples.push({ at, value });
    this.trim(at);
  }
  values(now = performance.now()) {
    this.trim(now);
    return this.samples.map((s) => s.value);
  }
  private trim(now: number) {
    let drop = 0;
    while (drop < this.samples.length && now - (this.samples[drop]?.at ?? now) > WINDOW_MS) drop++;
    if (drop) this.samples.splice(0, drop);
  }
}

export interface SceneCounts {
  objects: number;
  meshes: number;
  instancedMeshes: number;
  /** Drawn instances summed over every visible instanced mesh. */
  instances: number;
  skinned: number;
  shadowLights: number;
}

export interface RenderCounts {
  calls: number;
  triangles: number;
  /** `renderer.render` calls this frame (the fog pass draws in several). */
  passes: number;
  /** Milliseconds of JavaScript inside `renderer.render` this frame. */
  ms: number;
}

const frames = new Recent();
const renderMs = new Recent();
const ticks = new Recent();
const commits = new Recent();
const commitMs = new Recent();

let current: RenderCounts = { calls: 0, triangles: 0, passes: 0, ms: 0 };
let lastFrame: RenderCounts = { ...current };
let memory = { geometries: 0, textures: 0, programs: 0 };
let scene: SceneCounts = {
  objects: 0,
  meshes: 0,
  instancedMeshes: 0,
  instances: 0,
  skinned: 0,
  shadowLights: 0,
};

export const perfStats = {
  /** One `renderer.render` call finished. */
  addRender(calls: number, triangles: number, ms: number) {
    current.calls += calls;
    current.triangles += triangles;
    current.passes += 1;
    current.ms += ms;
  },
  /** A frame began: the previous one's renders are complete. */
  frameStart(intervalMs: number) {
    if (intervalMs > 0) frames.add(intervalMs);
    if (current.passes > 0) renderMs.add(current.ms);
    lastFrame = current;
    current = { calls: 0, triangles: 0, passes: 0, ms: 0 };
  },
  setMemory(value: typeof memory) {
    memory = value;
  },
  setScene(value: SceneCounts) {
    scene = value;
  },
  commit(ms: number) {
    commits.add(1);
    commitMs.add(ms);
  },
};

/** Runs one simulation tick and records how long it took. */
export function timedTick(advance: () => void) {
  const started = performance.now();
  advance();
  ticks.add(performance.now() - started);
}

const mean = (values: readonly number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
const percentile = (values: readonly number[], p: number) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
};

export interface PerfSnapshot {
  fps: number;
  frameMean: number;
  frameP95: number;
  frameMax: number;
  renderMean: number;
  render: RenderCounts;
  memory: typeof memory;
  scene: SceneCounts;
  ticksPerSecond: number;
  tickMean: number;
  tickMax: number;
  commitsPerSecond: number;
  commitMs: number;
  /** Megabytes of JavaScript heap in use (Chrome only), else null. */
  heapMb: number | null;
}

/** The last second, summed up. */
export function perfSnapshot(): PerfSnapshot {
  const f = frames.values();
  const t = ticks.values();
  const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return {
    fps: f.length,
    frameMean: mean(f),
    frameP95: percentile(f, 0.95),
    frameMax: Math.max(0, ...f),
    renderMean: mean(renderMs.values()),
    render: lastFrame,
    memory,
    scene,
    ticksPerSecond: t.length,
    tickMean: mean(t),
    tickMax: Math.max(0, ...t),
    commitsPerSecond: commits.values().length,
    commitMs: commitMs.values().reduce((a, b) => a + b, 0),
    heapMb: heap ? heap.usedJSHeapSize / 2 ** 20 : null,
  };
}
