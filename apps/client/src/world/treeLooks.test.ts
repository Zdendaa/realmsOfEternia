import { PROTOTYPE_MAP, SKIRMISH_MAP } from '@roe/game-data';
import { scatterDecorations, type MapDefinition } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createTreeLooks } from './treeLooks';

function looksOf(map: MapDefinition) {
  const trees = scatterDecorations(map).filter((d) => d.kind === 'tree');
  const look = createTreeLooks(map);
  const half = map.size / 2;
  const inside = trees.filter((t) => Math.abs(t.x) <= half && Math.abs(t.z) <= half);
  const border = trees.filter((t) => !inside.includes(t));
  const share = (list: typeof trees) =>
    list.filter((t) => look(t).kind === 'conifer').length / Math.max(list.length, 1);
  const hills = inside.filter((t) => t.y / map.terrain.hillHeight > 0.75);
  const low = inside.filter((t) => t.y / map.terrain.hillHeight < 0.25);
  return { trees, look, inside, border, share, hills, low };
}

describe('tree looks', () => {
  it.each([
    ['prototype', PROTOTYPE_MAP],
    ['skirmish', SKIRMISH_MAP],
  ] as const)('the %s map has pines on the border and mixed forests inside', (_, map) => {
    const { look, inside, border, share, hills, low } = looksOf(map);
    expect(border.length).toBeGreaterThan(0);
    expect(share(border)).toBe(1);
    // A real mix inside the map, with pines taking over the high ground.
    expect(share(inside)).toBeGreaterThan(0.15);
    expect(share(inside)).toBeLessThan(0.7);
    expect(share(hills)).toBeGreaterThan(share(low));
    for (const t of inside.slice(0, 200)) {
      const a = look(t);
      expect(a).toEqual(look(t));
      expect(a.shade).toBeGreaterThanOrEqual(0.9);
      expect(a.shade).toBeLessThanOrEqual(1.06);
    }
  });
});
