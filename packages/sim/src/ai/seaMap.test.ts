import {
  AI_PERSONALITIES,
  AI_RULES,
  isGate,
  isWall,
  SHRINE_ISLES_MAP,
  type AiPersonalityId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type Vec2 } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import { createSimContext } from '../context/simContext.js';
import { isWalkable, nearestWalkableCell } from '../nav/navGrid.js';
import { zoneAt } from '../nav/zones.js';
import { createUnit } from '../state/units.js';
import { play, setupOf } from '../test/aiMatch.js';
import { baseThreats } from './army.js';
import { aiKnowledge } from './knowledge.js';
import type { ManagerInput } from './manager.js';
import type { AiSighting, AiState } from './state.js';
import { chooseTarget, rallyPoint } from './targets.js';

// Whole matches are played headless here.
vi.setConfig({ testTimeout: 180_000 });

const minutes = (m: number) => m * 60 * SIMULATION_TICK_RATE;
const onShrineIsles = (personalities: readonly AiPersonalityId[] = ['balanced'], seed = 5) =>
  play(
    setupOf(
      personalities.map((p) => ['normal', p] as const),
      seed,
    ),
    { map: SHRINE_ISLES_MAP },
  );

describe('computer players on Shrine Isles', () => {
  it('march between homes over their own neck and the target’s, on land all the way', () => {
    const match = onShrineIsles(['balanced', 'aggressive', 'defensive']);
    const { ctx } = match;
    const sea = ctx.sea;
    if (!sea) throw new Error('Shrine Isles has a sea');
    const knowledge = aiKnowledge(ctx, match.state, 'ai-1');
    const slots = SHRINE_ISLES_MAP.startSlots;
    const gates = [...sea.gates.values()].map((g) => g.at);
    for (const from of slots) {
      for (const to of slots) {
        if (from === to) continue;
        const start = rallyPoint(from);
        const legs = knowledge.marchLegs(start, to);
        // Exactly the two necks on the way (never a third player's), then the target.
        expect(legs).toHaveLength(3);
        const [own, theirs] = legs as [Vec2, Vec2, Vec2];
        expect(gates).toContainEqual(own);
        expect(gates).toContainEqual(theirs);
        expect(zoneAt(sea, ctx.nav, own)).toBe(zoneAt(sea, ctx.nav, start));
        expect(zoneAt(sea, ctx.nav, theirs)).toBe(zoneAt(sea, ctx.nav, to));
        // Every leg on land, and every stretch walkable from the one before.
        let at = start;
        for (const leg of legs) {
          expect(nearestWalkableCell(ctx.nav, leg.x, leg.z)).toBeGreaterThanOrEqual(0);
          expect(
            ctx.paths.findPath(at, leg).reachedGoal || !isWalkable(ctx.nav, leg.x, leg.z),
          ).toBe(true);
          at = leg;
        }
      }
    }
    // The Shrine (on the hub) is one neck away; within a home, straight there.
    const hall = match.hall('ai-1');
    expect(knowledge.marchLegs(rallyPoint(hall), { x: 0, z: 5 })).toHaveLength(2);
    expect(knowledge.marchLegs(rallyPoint(hall), { x: hall.x, z: hall.z })).toHaveLength(1);
  });

  it('do not take an enemy across the sea for an attack on their base', () => {
    const match = onShrineIsles();
    const knowledge = aiKnowledge(match.ctx, match.state, 'ai-1');
    const hall = match.hall('ai-1');
    const enemy = createUnit(9000, 'swordsman', 'human', { x: hall.x + 10, z: hall.z });
    const input = (acrossSea: boolean) =>
      ({
        knowledge: { ...knowledge, enemyUnits: [enemy], acrossSea: () => acrossSea },
      }) as unknown as ManagerInput;
    expect(baseThreats(input(false)).map((u) => u.id)).toEqual([enemy.id]);
    expect(baseThreats(input(true))).toEqual([]);
  });

  it('choose what to attack by the way there, round the sea', () => {
    const match = onShrineIsles();
    const knowledge = aiKnowledge(match.ctx, match.state, 'ai-1');
    const from = { x: 0, z: 0 };
    const near: AiSighting = { id: 1, owner: 'human', type: 'barracks', x: 100, z: 0 };
    const far: AiSighting = { id: 2, owner: 'human', type: 'barracks', x: 0, z: 150 };
    const input = {
      knowledge: {
        ...knowledge,
        allyUnits: [],
        isEnemy: () => true,
        // The nearer one is across the water: 120 more on foot.
        seaDetour: (_: Vec2, b: Vec2) => (b.x === near.x && b.z === near.z ? 120 : 0),
      },
      memory: { ...(match.state.ai['ai-1'] as AiState), sightings: [near, far] },
      personality: AI_PERSONALITIES.balanced,
    } as unknown as ManagerInput;
    expect(chooseTarget(input, from)?.id).toBe(far.id);
  });

  it('wall in their home with a gate, open to their own and (around its ends) to enemies', () => {
    const match = onShrineIsles(['defensive'], 11);
    match.run(minutes(25));
    const own = match.state.buildings.filter((b) => b.ownerId === 'ai-1');
    expect(own.filter((b) => isWall(b.type)).length).toBeGreaterThan(0);
    expect(own.some((b) => isGate(b.type))).toBe(true);
    const ctx = createSimContext(match.world, match.state);
    const hall = match.hall('ai-1');
    const door = rallyPoint(hall, 6);
    // The hub, where every way into the home starts.
    const hub = { x: 0, z: AI_RULES.shrineStand + 10 };
    for (const passer of ['ai-1', 'human'] as const) {
      const regions = ctx.regions(passer);
      const at = (p: Vec2) => regions.of[nearestWalkableCell(ctx.nav, p.x, p.z, passer)];
      expect(at(door), passer).toBe(at(hub));
    }
    expect(match.refused).toEqual([]);
  });
});
