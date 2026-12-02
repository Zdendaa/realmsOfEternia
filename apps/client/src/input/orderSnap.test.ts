import {
  PROTOTYPE_MAP,
  PROTOTYPE_SETTLEMENT,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  type SettlementLayout,
} from '@roe/game-data';
import { clampToPlayableArea, isInPlayableArea, type MapDefinition } from '@roe/shared';
import { createMatch, createSimContext, isWalkable, validateCommand } from '@roe/sim';
import { describe, expect, it } from 'vitest';
import { snapOrderPoint } from './orderSnap';

const seat = {
  player: 'local',
  slot: 0,
  team: 1,
  color: 'blue',
  controller: { kind: 'human' },
} as const;

describe('clampToPlayableArea', () => {
  it('keeps inside points and pulls others to the nearest edge point', () => {
    const half = PROTOTYPE_MAP.size / 2;
    expect(clampToPlayableArea(PROTOTYPE_MAP, 5, -7)).toEqual({ x: 5, z: -7 });
    expect(clampToPlayableArea(PROTOTYPE_MAP, half + 30, 12)).toEqual({ x: half, z: 12 });
    expect(clampToPlayableArea(PROTOTYPE_MAP, -half - 1, half + 9)).toEqual({ x: -half, z: half });
  });
});

describe.each([
  ['prototype', PROTOTYPE_MAP, PROTOTYPE_SETTLEMENT],
  ['skirmish', SKIRMISH_MAP, SKIRMISH_SETTLEMENT],
] as [string, MapDefinition, SettlementLayout][])(
  'order snapping on the %s map',
  (_n, map, settlement) => {
    const { world, state } = createMatch(map, settlement, { seed: 1, seats: [seat] });
    const ctx = createSimContext(world, state, { dev: false, visions: ['local'] });
    const half = map.size / 2;
    const serfOf = () => {
      const serf = state.units.find((u) => u.ownerId === 'local' && u.type === 'serf');
      if (!serf) throw new Error('the match has no serf');
      return serf;
    };

    it('sends every click on the map, however far from walkable ground, somewhere walkable the sim accepts', () => {
      const serf = serfOf();
      let snapped = 0;
      let moved = 0;
      // A grid over the playable area and well beyond it (the mountains and the screen edge).
      for (let x = -half - 40; x <= half + 40; x += 7) {
        for (let z = -half - 40; z <= half + 40; z += 7) {
          const point = snapOrderPoint(map, ctx.nav, 'local', x, z);
          // Walkable ground is always within reach of any click on these maps.
          if (!point) throw new Error(`no walkable ground for a click at (${x}, ${z})`);
          const { x: px, z: pz } = point;
          expect(isWalkable(ctx.nav, px, pz, 'local')).toBe(true);
          expect(isInPlayableArea(map, px, pz)).toBe(true);
          // The sim accepts exactly what the client sends.
          const check = validateCommand(ctx, state, 'local', {
            type: 'moveUnits',
            unitIds: [serf.id],
            x: px,
            z: pz,
          });
          expect(check.ok, `order to (${px}, ${pz})`).toBe(true);
          snapped++;
          if (px !== x || pz !== z) moved++;
        }
      }
      expect(snapped).toBeGreaterThan(500);
      expect(moved).toBeGreaterThan(0);
    });

    it('leaves a walkable point alone', () => {
      const serf = serfOf();
      expect(isWalkable(ctx.nav, serf.x, serf.z, 'local')).toBe(true);
      expect(snapOrderPoint(map, ctx.nav, 'local', serf.x, serf.z)).toEqual({
        x: serf.x,
        z: serf.z,
      });
    });
  },
);
