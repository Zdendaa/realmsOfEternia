import {
  PROTOTYPE_MAP,
  SHRINE_ISLES_MAP,
  SKIRMISH_MAP,
  SKIRMISH_SETTLEMENT,
  isHallBuilding,
} from '@roe/game-data';
import type { MapDefinition, TriggerAction } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { MONSTER_PLAYER } from '../combat/hostility.js';
import { createSimContext } from '../context/simContext.js';
import { createMatch, type MatchSetup } from '../match/setup.js';
import { isWalkable } from '../nav/navGrid.js';
import type { UnitInstance } from '../state/units.js';
import {
  FRESH_MISSION,
  hasNeutralRaids,
  missionIssue,
  runTriggers,
  triggersOf,
} from './mission.js';

const ai = { kind: 'ai', difficulty: 'normal', personality: 'balanced' } as const;
/** Two players in opposite corners: slots 0 and 3 leave slots 1 and 2 empty. */
const setup: MatchSetup = {
  seed: 1,
  seats: [
    { player: 'a', slot: 0, team: 1, color: 'blue', controller: ai },
    { player: 'b', slot: 3, team: 2, color: 'red', controller: ai },
  ],
};
const action: TriggerAction = {
  type: 'wave',
  perStart: { distance: 40 },
  units: [
    { unit: 'skeletonMinion', count: 3 },
    { unit: 'skeletonWarrior', count: 2 },
  ],
};
const trigger = { id: 'w', when: { type: 'time', at: 0 }, actions: [action] } as const;

function fire(map: MapDefinition, hallsLeft?: (owner: string) => boolean) {
  const { world, state } = createMatch(map, SKIRMISH_SETTLEMENT, setup);
  const ctx = createSimContext(world, state);
  const buildings = state.buildings.filter(
    (b) => !isHallBuilding(b.type) || !b.ownerId || (hallsLeft?.(b.ownerId) ?? true),
  );
  const units: UnitInstance[] = [];
  const next = runTriggers([trigger], FRESH_MISSION, 0, {
    buildings,
    units,
    nextEntityId: state.nextEntityId,
    nav: ctx.nav,
  });
  return { ctx, buildings, units, next };
}

describe('a wave at every start (perStart)', () => {
  for (const map of [SKIRMISH_MAP, SHRINE_ISLES_MAP]) {
    describe(map.name, () => {
      const { ctx, buildings, units } = fire(map);
      const halls = buildings.filter((b) => isHallBuilding(b.type) && b.ownerId);

      it('sends the same wave to each player present, and none to empty slots', () => {
        expect(halls).toHaveLength(2);
        expect(units).toHaveLength(2 * 5);
        expect(units.every((u) => u.ownerId === MONSTER_PLAYER)).toBe(true);
        for (const hall of halls) {
          const mine = units.filter(
            (u) =>
              u.task.kind === 'attackMove' && Math.hypot(u.task.x - hall.x, u.task.z - hall.z) < 6,
          );
          expect(mine).toHaveLength(5);
        }
      });

      it('spawns each one toward the middle of the map, on walkable ground', () => {
        for (const hall of halls) {
          const mine = units.filter(
            (u) =>
              u.task.kind === 'attackMove' && Math.hypot(u.task.x - hall.x, u.task.z - hall.z) < 6,
          );
          const centre = {
            x: mine.reduce((s, u) => s + u.x, 0) / 5,
            z: mine.reduce((s, u) => s + u.z, 0) / 5,
          };
          const away = Math.hypot(centre.x - hall.x, centre.z - hall.z);
          expect(away).toBeGreaterThan(25);
          expect(away).toBeLessThan(55);
          // Nearer the middle than the hall is (or turned aside by water, never behind it).
          expect(Math.hypot(centre.x, centre.z)).toBeLessThan(Math.hypot(hall.x, hall.z) + 10);
          for (const u of mine) expect(isWalkable(ctx.nav, u.x, u.z)).toBe(true);
        }
      });
    });
  }

  it('skips a player whose Town Hall has fallen', () => {
    const { units } = fire(SKIRMISH_MAP, (owner) => owner === 'b');
    expect(units).toHaveLength(5);
  });

  it('plays out the same every time, ids and positions', () => {
    const [one, two] = [fire(SKIRMISH_MAP), fire(SKIRMISH_MAP)];
    expect(one.units).toEqual(two.units);
    expect(one.next.nextEntityId).toBe(two.next.nextEntityId);
  });
});

describe('a perStart wave in a mission', () => {
  it('needs a real distance', () => {
    const wave = (distance: number): MapDefinition => ({
      ...SKIRMISH_MAP,
      mission: {
        triggers: [{ ...trigger, actions: [{ ...action, perStart: { distance } }] }],
      },
    });
    expect(missionIssue(wave(40))).toBeNull();
    expect(missionIssue(wave(0))).toMatch(/distance/);
    expect(missionIssue(wave(Number.NaN))).toMatch(/distance/);
  });
});

describe('neutral raids are a choice of the setup', () => {
  for (const map of [SKIRMISH_MAP, SHRINE_ISLES_MAP]) {
    it(`${map.name}: off unless the setup asks`, () => {
      expect(hasNeutralRaids(map)).toBe(true);
      const triggers = (neutralRaids?: boolean) =>
        triggersOf(createMatch(map, SKIRMISH_SETTLEMENT, { ...setup, neutralRaids }).world.map);
      expect(triggers()).toHaveLength(0);
      expect(triggers(false)).toHaveLength(0);
      expect(triggers(true)).toHaveLength(10);
    });
  }

  it('leaves the single-player map’s scripted wave alone', () => {
    expect(hasNeutralRaids(PROTOTYPE_MAP)).toBe(false);
  });
});
