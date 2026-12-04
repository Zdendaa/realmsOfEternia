import { AI_RULES, SKIRMISH_MAP, SKIRMISH_SETTLEMENT } from '@roe/game-data';
import type { Decoration } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../state/gameState.js';
import { initialAmount, isHarvestable } from '../state/resourceNodes.js';
import { createWorld } from '../world/createWorld.js';

const world = createWorld(SKIRMISH_MAP, SKIRMISH_SETTLEMENT);
const rocks = world.decorations.filter((d) => d.kind === 'rock' && isHarvestable(world, d));
const within = (p: { x: number; z: number }, r: number) =>
  rocks.filter((d) => Math.hypot(d.x - p.x, d.z - p.z) <= r);

describe('stone on Four Corners', () => {
  it('every quarry is placed in full', () => {
    const short = SKIRMISH_MAP.groves
      .filter((g) => g.kind === 'rock')
      .map((g) => ({ at: `${g.x},${g.z}`, placed: within(g, g.radius).length, wanted: g.count }))
      .filter((g) => g.placed < g.wanted);
    expect(short).toEqual([]);
  });

  it('every start can reach about the same quarry stone, and plenty of stone in all', () => {
    const state = createInitialState(world, { owner: 'alice' });
    const halls = state.buildings.filter((b) => b.type === 'townHall');
    expect(halls).toHaveLength(4);
    const quarries = SKIRMISH_MAP.groves.filter((g) => g.kind === 'rock');
    const inQuarry = (d: Decoration) =>
      quarries.some((g) => Math.hypot(d.x - g.x, d.z - g.z) <= g.radius);
    const stone = (nodes: Decoration[]) => nodes.reduce((sum, d) => sum + initialAmount(d), 0);
    const reach = halls.map((h) => within(h, AI_RULES.farGatherRadius));
    // Stray rocks are luck; the quarries are the same for everyone (but for rock sizes).
    const quarry = reach.map((nodes) => stone(nodes.filter(inQuarry)));
    expect(Math.min(...quarry) / Math.max(...quarry)).toBeGreaterThan(0.9);
    expect(Math.min(...reach.map(stone))).toBeGreaterThan(350);
  });

  it('no rock lies on a deposit, in water or in a village', () => {
    const misplaced = rocks.filter(
      (d) =>
        world.deposits.some((p) => Math.hypot(p.x - d.x, p.z - d.z) < p.radius + 5) ||
        world.water.isWater(d.x, d.z) ||
        world.buildings.some((b) => Math.hypot(b.x - d.x, b.z - d.z) < 3),
    );
    expect(misplaced).toEqual([]);
  });
});
