/**
 * `matchConfig` builds the page's match the moment it is imported. The main menu and the
 * lobby must not import it, even indirectly: a network match starts after them, and the
 * page would already have built the single-player map instead.
 */
import { describe, expect, it } from 'vitest';

/** Every source file's text, by its path from `src`. */
const SOURCES = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
  ).map(([path, text]) => [new URL(path, 'file:///src/state/').pathname.slice(5), text]),
);
/** Static imports and re-exports of values (`import type` is gone at run time). */
const IMPORTS = /^(?:import|export)\s+(?!type\b)[^;]*?from\s+'(\.[^']+)'/gm;

/** The source file an import names, or undefined (a stylesheet, say). */
const fileOf = (from: string, path: string) => {
  const base = new URL(path, `file:///src/${from}`).pathname.slice(5);
  return ['.ts', '.tsx', '/index.ts', ''].map((end) => base + end).find((p) => p in SOURCES);
};

/** The import chain from `entry` to `target`, or null when there is none. */
function chainTo(entry: string, target: string): string[] | null {
  const queue = [[entry]];
  const seen = new Set<string>();
  for (let chain = queue.shift(); chain; chain = queue.shift()) {
    const at = chain.at(-1) as string;
    if (at === target) return chain;
    for (const [, path] of (SOURCES[at] as string).matchAll(IMPORTS)) {
      const next = fileOf(at, path as string);
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push([...chain, next]);
      }
    }
  }
  return null;
}

describe('the page before a match', () => {
  it('does not build one', () => {
    expect(chainTo('main.tsx', 'state/matchConfig.ts')).toBeNull();
  });

  it('is checked by a search that does find imports', () => {
    expect(chainTo('Game.tsx', 'state/matchConfig.ts')).not.toBeNull();
  });
});
