/**
 * `?bench` (development and production): `scripts/perf-bench.mjs` reaches the game's store
 * and the renderer's state through `window.__roeBench`. Without the parameter nothing is
 * exposed. The benchmark only reads them, fast-forwards the simulation (single player) and
 * moves the camera.
 */
export const BENCH =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('bench');

export function exposeForBench(name: string, value: unknown): void {
  if (!BENCH) return;
  const target = window as unknown as { __roeBench?: Record<string, unknown> };
  target.__roeBench = { ...target.__roeBench, [name]: value };
}
