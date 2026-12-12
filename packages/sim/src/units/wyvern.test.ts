import {
  BUILDINGS,
  FACTIONS,
  isFlying,
  RESOURCE_IDS,
  TECHNOLOGIES,
  trainsOf,
  UNITS,
  type ResourceAmounts,
  type SettlementLayout,
  type UnitKind,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import type { Command } from '../commands/types.js';
import { createSimContext } from '../context/simContext.js';
import { createInitialState, type GameState } from '../state/gameState.js';
import { isAlive } from '../state/units.js';
import { FLAT_MAP, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { createWorld } from '../world/createWorld.js';

const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 500])) as ResourceAmounts;
const LAYOUT: SettlementLayout = { ...TOWN, startingSerfs: 0 };
const seconds = (s: number) => Math.round(s * SIMULATION_TICK_RATE);

function game() {
  const world = createWorld(FLAT_MAP, LAYOUT);
  const initial = createInitialState(world, { owner: 'alice', resources: RICH });
  const ctx = createSimContext(world, initial, { dev: true });
  let state: GameState = initial;
  const g = {
    get state() {
      return state;
    },
    step(...commands: Command[]) {
      state = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer: 'alice', command })),
      ).state;
    },
    run(ticks: number, until?: () => boolean) {
      for (let i = 0; i < ticks && !until?.(); i++) g.step();
    },
    spawn(owner: string, unit: UnitKind, x: number, z: number, count = 1): EntityId[] {
      const first = state.nextEntityId;
      g.step({ type: 'debugSpawn', unit, count, x, z, owner });
      return Array.from({ length: count }, (_, i) => first + i);
    },
    alive: (ids: readonly EntityId[]) =>
      state.units.filter((u) => ids.includes(u.id) && isAlive(u)).length,
    unit: (id: EntityId) => state.units.find((u) => u.id === id),
  };
  return g;
}

/** Soldiers `count` of `kind` (alice's, out of the wyvern's reach until it comes) against one wyvern. */
function duel(kind: UnitKind, count: number, seconds_ = 90) {
  const g = game();
  const defenders = g.spawn('alice', kind, 0, 0, count);
  const [wyvern = 0] = g.spawn('enemy', 'wyvern', 8, 0);
  g.run(seconds(seconds_), () => g.alive(defenders) === 0 || !g.unit(wyvern)?.health);
  return { defenders: g.alive(defenders), wyvern: isAlive(g.unit(wyvern) ?? ({} as never)) };
}

describe('the Wyvern as data', () => {
  it('is the Orcs’ flier: a faction unit, trained at the Wyvern Roost behind its technology', () => {
    expect(isFlying('wyvern')).toBe(true);
    expect(UNITS.wyvern.combat.armorClass).toBe('air');
    expect(FACTIONS.orc.units).toContain('wyvern');
    expect(FACTIONS.orc.unitRoles.air).toBe('wyvern');
    expect(FACTIONS.orc.buildingRoles.airTraining).toBe('orcRoost');
    expect(trainsOf('orcRoost')).toEqual(['wyvern']);
    expect(BUILDINGS.orcRoost.requires).toBe('wyvernTaming');
    expect(FACTIONS.orc.technologies).toContain('wyvernTaming');
    expect((TECHNOLOGIES.wyvernTaming as { faction?: string }).faction).toBe('orc');
  });

  it('is nobody else’s: the Humans have no flier and no Roost', () => {
    expect(FACTIONS.human.units).not.toContain('wyvern');
    expect(FACTIONS.human.buildings).not.toContain('orcRoost');
    expect(FACTIONS.human.unitRoles.air).toBeNull();
    expect(FACTIONS.human.buildingRoles.airTraining).toBeNull();
    expect(FACTIONS.human.units.some((u) => isFlying(u))).toBe(false);
  });
});

describe('the Wyvern in a fight', () => {
  it('cannot be hurt by melee: Grunts and Brutes stand and watch', () => {
    const g = game();
    const grunts = g.spawn('alice', 'grunt', 0, 0, 4);
    const [wyvern = 0] = g.spawn('enemy', 'wyvern', 4, 0);
    g.run(seconds(10));
    expect(g.unit(wyvern)?.health).toBeLessThan(UNITS.wyvern.combat.health + 1);
    expect(g.unit(wyvern)?.health).toBe(UNITS.wyvern.combat.health);
    expect(g.alive(grunts)).toBeLessThan(4);
  });

  it('is beaten by eight Archers, and by Axethrowers', () => {
    expect(duel('archer', 8).wyvern).toBe(false);
    expect(duel('axethrower', 6).wyvern).toBe(false);
  });

  it('beats a few Archers that stand alone', () => {
    expect(duel('archer', 3).defenders).toBe(0);
  });
});
