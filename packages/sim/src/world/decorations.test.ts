import {
  DECORATION_BODIES,
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
} from '@roe/game-data';
import type { MapDefinition } from '@roe/shared';
import type { SettlementLayout } from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { createWorld } from './createWorld.js';

describe.each([
  ['prototype', PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT],
  ['skirmish', SKIRMISH_MAP, SKIRMISH_SETTLEMENT],
] as [string, MapDefinition, SettlementLayout][])('decorations on %s', (_name, map, settlement) => {
  const { decorations } = createWorld(map, settlement);
  const trees = decorations.filter((d) => d.kind === 'tree');
  const rocks = decorations.filter((d) => d.kind === 'rock');

  it('keeps every rock clear of every tree', () => {
    const touching = rocks.filter((rock) =>
      trees.some(
        (tree) =>
          Math.hypot(tree.x - rock.x, tree.z - rock.z) <
          DECORATION_BODIES.tree * tree.scale + DECORATION_BODIES.rock * rock.scale,
      ),
    );
    expect(touching).toEqual([]);
  });

  it('still places every rock the map asks for', () => {
    const wanted =
      map.decorations.filter((r) => r.kind === 'rock').reduce((n, r) => n + r.count, 0) +
      (map.groves ?? []).filter((g) => g.kind === 'rock').reduce((n, g) => n + g.count, 0);
    expect(rocks).toHaveLength(wanted);
  });
});
