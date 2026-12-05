/**
 * Frame counter for `?perf=1`: fps, mean and 95th-percentile frame time, GPU time per frame
 * (WebGL timer queries, where the browser offers them), the drawing buffer's size and the
 * seconds since the page loaded, on screen. GPU time runs from one frame's start to the next
 * (an upper bound: it includes the GPU waiting), so compare it between runs, not with the
 * frame time.
 *
 * Self-contained on purpose: it imports nothing from the game, so `scripts/perf-bisect.sh`
 * can drop this file into older commits and measure them the same way. `index.html` loads
 * it before the game, so it sees the WebGL context being made.
 */

/** Frames are summed up over this many milliseconds. */
const WINDOW_MS = 1000;

interface Timing {
  context: WebGL2RenderingContext;
  timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  running: WebGLQuery | null;
  waiting: WebGLQuery[];
}

if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('perf')) {
  install();
}

function install(): void {
  const timings: Timing[] = [];
  const makeContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    ...args: unknown[]
  ): RenderingContext | null {
    const context = Reflect.apply(makeContext, this, args) as RenderingContext | null;
    if (args[0] === 'webgl2' && context instanceof WebGL2RenderingContext) {
      const timer = context.getExtension('EXT_disjoint_timer_query_webgl2') as Timing['timer'];
      timings.push({ context, timer, running: null, waiting: [] });
    }
    return context;
  } as typeof makeContext;

  // The game's canvas (inside `.game-canvas` at every commit since the polish steps), else
  // the biggest WebGL canvas on the page; null until the game draws.
  const mainTiming = () => {
    const game = document.querySelector('.game-canvas canvas');
    let best: Timing | null = null;
    for (const t of timings) {
      const canvas = t.context.canvas as HTMLCanvasElement;
      if (canvas === game) return t;
      if (!canvas.isConnected) continue;
      if (!best || canvas.width * canvas.height > area(best)) best = t;
    }
    return game ? null : best;
  };
  const area = (t: Timing) => t.context.canvas.width * t.context.canvas.height;

  const label = document.createElement('div');
  label.style.cssText =
    'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:10000;' +
    'padding:4px 10px;border-radius:6px;background:rgba(0,0,0,0.75);color:#fff;' +
    'font:12px/1.4 ui-monospace,monospace;pointer-events:none;white-space:pre';
  label.textContent = 'perf: waiting for the game';
  const show = () => document.body.append(label);
  if (document.body) show();
  else window.addEventListener('DOMContentLoaded', show);

  const commit = new URL(import.meta.url).searchParams.get('commit');
  const started = performance.now();
  let frames: number[] = [];
  let gpu: number[] = [];
  let last = 0;
  let windowStart = 0;

  // Runs first in every frame (installed before the game's own loop): ends the GPU timing of
  // the previous frame's work and starts the next one.
  const frame = (now: number) => {
    if (last) frames.push(now - last);
    last = now;
    const timing = mainTiming();
    if (timing) measureGpu(timing, gpu);
    if (now - windowStart >= WINDOW_MS && frames.length > 0) {
      label.textContent = describe(frames, gpu, timing, (now - started) / 1000, commit);
      frames = [];
      gpu = [];
      windowStart = now;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Collects finished GPU timings into `into` and starts timing this frame. */
function measureGpu(timing: Timing, into: number[]): void {
  const { context: gl, timer } = timing;
  if (!timer) return;
  if (timing.running) {
    gl.endQuery(timer.TIME_ELAPSED_EXT);
    timing.waiting.push(timing.running);
  }
  timing.waiting = timing.waiting.filter((query) => {
    if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true;
    if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      into.push((gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6);
    }
    gl.deleteQuery(query);
    return false;
  });
  timing.running = gl.createQuery();
  if (timing.running) gl.beginQuery(timer.TIME_ELAPSED_EXT, timing.running);
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);

/** The value below which 95 % of `values` lie. */
export function percentile95(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] as number;
}

function describe(
  frames: readonly number[],
  gpu: readonly number[],
  timing: Timing | null,
  seconds: number,
  commit: string | null,
): string {
  const frameMs = mean(frames);
  const canvas = timing?.context.canvas;
  const size = canvas ? `${canvas.width}×${canvas.height} @${window.devicePixelRatio}` : '–';
  const gpuText = !timing?.timer ? 'GPU n/a' : `GPU ${mean(gpu).toFixed(1)} ms`;
  return [
    `${commit ? `${commit} · ` : ''}${Math.round(1000 / frameMs)} fps · frame ${frameMs.toFixed(1)} ms` +
      ` (p95 ${percentile95(frames).toFixed(1)}) · ${gpuText}`,
    `${size} · t ${Math.round(seconds)} s`,
  ].join('\n');
}
