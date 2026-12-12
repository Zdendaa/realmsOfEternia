import {
  attackOf,
  buildingHealthOf,
  combatOf,
  damageAgainst,
  RESOURCE_IDS,
  RESOURCE_NODES,
  TECH_IDS,
  TECHNOLOGIES,
  towerOf,
  UNITS,
  type BuildingId,
  type ResourceAmounts,
  type SettlementLayout,
  type StatEffect,
  type TechId,
  type TechnologyDefinition,
  type UnitKind,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId, type MapDefinition } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { buildingMaxHealth } from '../combat/buildings.js';
import { Hits } from '../combat/damage.js';
import { applySplashImpacts } from '../combat/siege.js';
import { createUnitGrid } from '../combat/targeting.js';
import { towerDamage } from '../combat/towerImpacts.js';
import type { Command } from '../commands/types.js';
import { repairCost } from '../construction/repair.js';
import { createSimContext, syncContext } from '../context/simContext.js';
import { maxHealthOf, unitAttack } from '../heroes/heroes.js';
import { createInitialState, type BuildingInstance, type GameState } from '../state/gameState.js';
import { createUnit, type UnitInstance } from '../state/units.js';
import { FLAT_MAP, RESOURCE_MAP, TOWN } from '../test/fixtures.js';
import { stepGame } from '../tick/stepGame.js';
import { trainTicks } from '../training/training.js';
import { createWorld } from '../world/createWorld.js';
import { researchTicks, type ResearchState } from './research.js';
import { buildingStats, economyStats, unitStats } from './stats.js';

const RICH = Object.fromEntries(RESOURCE_IDS.map((id) => [id, 500])) as ResourceAmounts;
const EMPTY: SettlementLayout = { ...TOWN, startingSerfs: 0 };

/** `value`, which the test knows is there. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
}

const researched = (done: readonly TechId[], player = 'alice'): ResearchState => ({
  [player]: { done, queue: [], readyAt: 0 },
});

/**
 * Runs `body` with `technology` also having `effects`: for the stats no technology in the
 * game changes yet. (Every test passes new research lists, so nothing stays cached.)
 */
function withEffects(technology: TechId, effects: readonly StatEffect[], body: () => void) {
  const definition = TECHNOLOGIES[technology] as { effects?: readonly StatEffect[] };
  const original = definition.effects;
  definition.effects = [...(original ?? []), ...effects];
  try {
    body();
  } finally {
    definition.effects = original;
  }
}

/** Alice on a flat map; `bob` is the enemy. */
function game(
  research: readonly TechId[] = [],
  { map = FLAT_MAP, layout = EMPTY }: { map?: MapDefinition; layout?: SettlementLayout } = {},
) {
  const world = createWorld(map, layout);
  const initial = createInitialState(world, { owner: 'alice', resources: RICH, research });
  const ctx = createSimContext(world, initial, { dev: true });
  let state: GameState = initial;
  const g = {
    world,
    ctx,
    get state() {
      return state;
    },
    set(change: (s: GameState) => GameState) {
      state = change(state);
      syncContext(ctx, state);
    },
    step(...commands: Command[]) {
      const result = stepGame(
        ctx,
        state,
        commands.map((command) => ({ issuer: 'alice', command })),
      );
      state = result.state;
      return result.results.map((r) => (r.ok ? [] : r.check.issues));
    },
    run(ticks: number, until?: () => boolean) {
      for (let i = 0; i < ticks; i++) {
        if (until?.()) return i;
        g.step();
      }
      return until && !until() ? -1 : ticks;
    },
    spawn(unit: UnitKind, x: number, z: number, owner = 'alice'): EntityId {
      const id = state.nextEntityId;
      g.step({ type: 'debugSpawn', unit, count: 1, x, z, owner });
      return id;
    },
    unit(id: EntityId): UnitInstance {
      const found = state.units.find((u) => u.id === id);
      if (!found) throw new Error(`no unit ${id}`);
      return found;
    },
    /** A finished building of `type`; returns its id. */
    building(type: BuildingId, x: number, z: number, ownerId = 'alice'): EntityId {
      const id = state.nextEntityId;
      const built: BuildingInstance = {
        id,
        type,
        x,
        z,
        rotation: 0,
        ownerId,
        status: 'complete',
      };
      g.set((s) => ({ ...s, buildings: [...s.buildings, built], nextEntityId: id + 1 }));
      return id;
    },
    give(player: string, done: readonly TechId[]) {
      g.set((s) => ({ ...s, research: { ...s.research, ...researched(done, player) } }));
    },
  };
  return g;
}

/** The health an enemy loses to the first blow of `attacker` standing next to it. */
function firstBlow(
  attacker: UnitKind,
  victim: UnitKind,
  mine: readonly TechId[],
  theirs: readonly TechId[],
): number {
  const g = game(mine);
  g.give('bob', theirs);
  const target = g.spawn(victim, 1.5, 25, 'bob');
  g.set((s) => ({
    ...s,
    // It doesn't hit back first: its own attack is far from ready.
    units: s.units.map((u) =>
      u.id === target && u.combat ? { ...u, combat: { ...u.combat, readyAt: 100_000 } } : u,
    ),
  }));
  const full = g.unit(target).health;
  g.spawn(attacker, 0, 25);
  g.run(100, () => g.unit(target).health < full);
  return full - g.unit(target).health;
}

describe('upgrade data (game data)', () => {
  const all = TECH_IDS.map((id) => TECHNOLOGIES[id] as TechnologyDefinition);

  it('targets only unit kinds that exist', () => {
    for (const tech of all) {
      for (const effect of tech.effects ?? []) {
        if (!('target' in effect) || typeof effect.target !== 'object') continue;
        if ('kinds' in effect.target) {
          for (const kind of effect.target.kinds) expect(Object.keys(UNITS)).toContain(kind);
        }
      }
    }
  });

  it('numbers each series from I upward, each tier needing the one before', () => {
    const series = new Map<string, TechnologyDefinition[]>();
    for (const tech of all) {
      if (!tech.series) continue;
      series.set(tech.series.id, [...(series.get(tech.series.id) ?? []), tech]);
    }
    expect(series.size).toBeGreaterThan(0);
    for (const tiers of series.values()) {
      expect(tiers.map((t) => t.series?.tier)).toEqual(tiers.map((_, i) => i + 1));
      tiers.slice(1).forEach((t, i) => expect(t.requires).toContain(tiers[i]?.id));
    }
  });
});

describe('stat lookups', () => {
  it('give the game data’s own objects to those without upgrades', () => {
    for (const research of [{}, researched(['masonry']), researched(['forgedBlades1'], 'bob')]) {
      const stats = unitStats(research, 'alice', 'swordsman');
      expect(stats.combat).toBe(combatOf('swordsman'));
      expect(buildingStats(research, 'alice', 'stoneTower').tower).toBe(towerOf('stoneTower'));
      expect(buildingStats(research, 'alice', 'house').health).toBe(buildingHealthOf('house'));
      expect(economyStats(research, 'alice')).toEqual({ chopTime: 1, growTime: 1 });
    }
  });

  it('change only the owner’s targeted kinds', () => {
    const research = researched(['forgedBlades1', 'chainMail1']);
    const damage = (owner: string | null, kind: UnitKind) =>
      unitStats(research, owner, kind).combat.attack?.damage;
    const base = (kind: UnitKind) => attackOf(kind)?.damage ?? 0;
    expect(damage('alice', 'swordsman')).toBe(base('swordsman') + 1);
    expect(damage('alice', 'spearman')).toBe(base('spearman') + 1);
    expect(damage('alice', 'archer')).toBe(base('archer'));
    expect(damage('bob', 'swordsman')).toBe(base('swordsman'));
    expect(damage(null, 'swordsman')).toBe(base('swordsman'));
    // Chain mail is for the infantry armor class, not for archers.
    const armor = (kind: UnitKind) => unitStats(research, 'alice', kind).combat.armor;
    expect(armor('commander')).toBe(combatOf('commander').armor + 1);
    expect(armor('archer')).toBe(combatOf('archer').armor);
  });

  it('add before multiplying, whatever order things were researched in', () => {
    withEffects('drill', [{ stat: 'damage', op: 'mul', amount: 2, target: 'all' }], () => {
      for (const done of [
        ['drill', 'forgedBlades1'],
        ['forgedBlades1', 'drill'],
      ] as const) {
        const attack = unitStats(researched(done), 'alice', 'swordsman').combat.attack;
        expect(attack?.damage).toBe(((attackOf('swordsman')?.damage ?? 0) + 1) * 2);
      }
    });
  });

  it('are worked out once per list of researched technologies', () => {
    const research = researched(['forgedBlades1']);
    expect(unitStats(research, 'alice', 'swordsman')).toBe(
      unitStats({ ...research }, 'alice', 'swordsman'),
    );
  });

  it('stack the tiers of a series', () => {
    const research = researched(['forgedBlades1', 'forgedBlades2', 'forgedBlades3']);
    expect(unitStats(research, 'alice', 'spearman').combat.attack?.damage).toBe(
      (attackOf('spearman')?.damage ?? 0) + 3,
    );
    const walls = researched(['reinforcedMasonry1', 'reinforcedMasonry2']);
    expect(buildingStats(walls, 'alice', 'stoneWall').health).toBe(
      Math.round(buildingHealthOf('stoneWall') * 1.15 * 1.15),
    );
  });

  it('keep a hero’s growth on top of its upgraded numbers', () => {
    const research = researched(['chainMail1', 'forgedBlades1']);
    withEffects(
      'drill',
      [
        { stat: 'health', op: 'add', amount: 10, target: { kinds: ['commander'] } },
        { stat: 'damage', op: 'add', amount: 3, target: { kinds: ['commander'] } },
      ],
      () => {
        const hero = {
          type: 'commander' as const,
          ownerId: 'alice',
          hero: { level: 3, experience: 0, cooldowns: {}, hurtAt: null },
        };
        const upgraded = researched(['drill', ...(research.alice?.done ?? [])]);
        expect(maxHealthOf(upgraded, hero)).toBe(maxHealthOf({}, hero) + 10);
        expect(unitAttack(upgraded, hero)?.damage).toBe((unitAttack({}, hero)?.damage ?? 0) + 3);
      },
    );
  });
});

describe('upgrades in play', () => {
  it('make blows harder (damage) and blunt them (armor)', () => {
    const base = firstBlow('swordsman', 'spearman', [], []);
    expect(base).toBe(damageAgainst(must(attackOf('swordsman')), combatOf('spearman')));
    // The bonus against infantry applies to the upgraded damage too.
    const sharper = {
      ...must(attackOf('swordsman')),
      damage: must(attackOf('swordsman')).damage + 2,
    };
    expect(firstBlow('swordsman', 'spearman', ['forgedBlades1', 'forgedBlades2'], [])).toBe(
      damageAgainst(sharper, combatOf('spearman')),
    );
    expect(firstBlow('swordsman', 'spearman', [], ['chainMail1'])).toBe(base - 1);
  });

  it('count in a splash shot as it lands: the shooter’s damage, the target’s armor', () => {
    const g = game();
    const target = g.spawn('swordsman', 0, 25, 'bob');
    const lands = (research: ResearchState) => {
      const hits = new Hits();
      applySplashImpacts(
        g.state.teams,
        [
          {
            attackerId: 999,
            ownerId: 'alice',
            targetId: target,
            ammo: 'rock',
            damage: 0,
            weapon: 'catapult',
            aim: { x: 0, z: 25 },
            fromX: 0,
            fromZ: 0,
            firedAt: 0,
            impactAt: 1,
          },
        ],
        () => createUnitGrid(g.state.units),
        [],
        hits,
        research,
        0,
      );
      return hits.of(target);
    };
    const base = lands({});
    expect(base).toBeGreaterThan(1);
    expect(lands(researched(['chainMail1'], 'bob'))).toBe(base - 1);
    withEffects(
      'drill',
      [{ stat: 'damage', op: 'add', amount: 4, target: { kinds: ['catapult'] } }],
      () => expect(lands(researched(['drill']))).toBeGreaterThan(base),
    );
  });

  it('let archers shoot from farther (range)', () => {
    const stoodAt = (research: readonly TechId[]) => {
      const g = game(research);
      const target = g.spawn('ram', 0, 40, 'bob');
      const archer = g.spawn('archer', 0, 12);
      g.step({ type: 'attack', unitIds: [archer], targetId: target });
      g.run(400, () => g.unit(archer).activity === 'attacking');
      return Math.abs(g.unit(target).z - g.unit(archer).z);
    };
    const gained = stoodAt(['fletching1', 'fletching2']) - stoodAt([]);
    expect(gained).toBeGreaterThan(0.6);
    expect(gained).toBeLessThan(1.4);
  });

  it('shorten the time between blows (cooldown)', () => {
    withEffects('drill', [{ stat: 'cooldown', op: 'mul', amount: 0.5, target: 'all' }], () => {
      const wait = (research: readonly TechId[]) => {
        const g = game(research);
        g.spawn('ram', 1.5, 25, 'bob');
        const mine = g.spawn('swordsman', 0, 25);
        g.run(100, () => g.unit(mine).combat?.strikeAt != null);
        return (g.unit(mine).combat?.readyAt ?? 0) - g.state.tick;
      };
      expect(wait(['drill'])).toBeLessThan(wait([]) * 0.65);
    });
  });

  it('make units walk faster (speed)', () => {
    withEffects('drill', [{ stat: 'speed', op: 'mul', amount: 1.5, target: 'all' }], () => {
      const walked = (research: readonly TechId[]) => {
        const g = game(research);
        const id = g.spawn('swordsman', -30, 25);
        g.step({ type: 'moveUnits', unitIds: [id], x: 30, z: 25 });
        g.run(100);
        return g.unit(id).x + 30;
      };
      expect(walked(['drill']) / walked([])).toBeCloseTo(1.5, 1);
    });
  });

  it('give new units, and those alive when it finishes, the upgraded health', () => {
    withEffects(
      'masonry',
      [{ stat: 'health', op: 'add', amount: 25, target: { kinds: ['swordsman'] } }],
      () => {
        const g = game();
        const library = g.building('library', 0, 25);
        const hurt = g.spawn('swordsman', -10, 25);
        g.set((s) => ({
          ...s,
          units: s.units.map((u) => (u.id === hurt ? { ...u, health: 50 } : u)),
        }));
        g.step({ type: 'startResearch', buildingId: library, tech: 'masonry' });
        g.run(researchTicks('masonry') + 1);
        expect(g.unit(hurt).health).toBe(75);
        const fresh = g.spawn('swordsman', 10, 25);
        expect(g.unit(fresh).health).toBe(combatOf('swordsman').health + 25);
        expect(maxHealthOf(g.state.research, g.unit(fresh))).toBe(g.unit(fresh).health);
      },
    );
  });

  it('shorten training, from the next unit that starts (training time)', () => {
    const g = game();
    const barracks = g.building('barracks', 0, 25);
    g.building('house', 20, 25);
    const train = () => g.step({ type: 'trainUnit', buildingId: barracks, unit: 'swordsman' });
    train();
    train();
    const length = () => {
      const queue = must(g.state.training[barracks]);
      return queue.readyAt - queue.startedAt;
    };
    expect(length()).toBe(trainTicks('swordsman'));
    g.give('alice', ['drill']);
    expect(length()).toBe(trainTicks('swordsman'));
    g.run(trainTicks('swordsman'), () => g.state.training[barracks]?.queue.length === 1);
    expect(length()).toBe(Math.round(UNITS.swordsman.trainTime * 0.85 * SIMULATION_TICK_RATE));
  });

  it('give buildings and walls more health, and price repairs by it', () => {
    const research = researched(['reinforcedMasonry1']);
    const max = (type: BuildingId, with_: ResearchState) =>
      buildingMaxHealth(with_, { type, ownerId: 'alice', status: 'complete' }, undefined);
    expect(max('house', research)).toBe(Math.round(buildingHealthOf('house') * 1.1));
    expect(max('palisade', research)).toBe(Math.round(buildingHealthOf('palisade') * 1.15));
    // Damage that destroys a plain house leaves an upgraded one standing.
    const survives = (done: readonly TechId[]) => {
      const g = game(done);
      const house = g.building('house', 0, 25);
      g.set((s) => ({ ...s, buildingDamage: { [house]: buildingHealthOf('house') - 1 } }));
      g.spawn('swordsman', 0, 28.5, 'bob');
      g.run(100, () => (g.state.buildingDamage[house] ?? 0) >= buildingHealthOf('house'));
      return g.state.buildings.some((b) => b.id === house);
    };
    expect(survives([])).toBe(false);
    expect(survives(['reinforcedMasonry1'])).toBe(true);
    // Repairing the same damage is a smaller share of a sturdier building.
    const full = buildingHealthOf('barracks');
    expect(repairCost('barracks', full, full * 4)).toEqual({ wood: 1 });
  });

  it('make towers hit harder, direct shots and bursts alike (tower damage)', () => {
    const shot = (done: readonly TechId[]) => {
      const g = game(done);
      g.building('stoneTower', 0, 25);
      g.spawn('ram', 0, 33, 'bob');
      g.run(100, () => g.state.projectiles.length > 0);
      return g.state.projectiles[0]?.damage ?? 0;
    };
    expect(shot(['towerGarrison1', 'towerGarrison2'])).toBeGreaterThan(shot([]));
    const burst = must(buildingStats(researched(['towerGarrison1']), 'alice', 'fireTower').tower);
    expect(burst.attack.damage).toBeCloseTo(must(towerOf('fireTower')).attack.damage * 1.1);
    const unit = createUnit(1, 'serf', 'bob', { x: 0, z: 0 });
    expect(towerDamage(burst.attack, unit, {})).toBeGreaterThan(
      towerDamage(must(towerOf('fireTower')).attack, unit, {}),
    );
  });

  it('let towers reach farther (tower range)', () => {
    withEffects('drill', [{ stat: 'towerRange', op: 'add', amount: 4 }], () => {
      const shoots = (done: readonly TechId[]) => {
        const g = game(done);
        g.building('stoneTower', 0, 20);
        const far = (towerOf('stoneTower')?.attack.range ?? 0) + 2;
        g.spawn('ram', 0, 20 + far, 'bob');
        g.run(20);
        return g.state.projectiles.length > 0;
      };
      expect(shoots([])).toBe(false);
      expect(shoots(['drill'])).toBe(true);
    });
  });

  it('let serfs fell trees sooner (chopping time)', () => {
    const firstLog = (done: readonly TechId[]) => {
      const g = game(done, { map: RESOURCE_MAP, layout: TOWN });
      const serf = must(g.state.units.find((u) => u.type === 'serf')).id;
      const tree = g.world.decorations
        .filter((d) => d.kind === 'tree')
        .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z) || a.id - b.id)[0];
      g.step({ type: 'gather', unitIds: [serf], nodeId: must(tree).id });
      g.run(600, () => g.unit(serf).activity === 'working');
      return g.run(100, () => g.unit(serf).carrying !== null);
    };
    const work = RESOURCE_NODES.tree.workSeconds * SIMULATION_TICK_RATE;
    expect(firstLog([]) - firstLog(['sharpAxes'])).toBe(Math.round(work * 0.5));
  });

  it('ripen sown fields sooner (growing time), keeping a growing one’s own length', () => {
    const growth = (done: readonly TechId[]) => {
      const g = game(done);
      const field = g.building('field', 0, 25);
      g.building('house', 20, 25);
      g.run(3000, () => {
        const f = g.state.fields[field];
        return f?.phase === 'growing';
      });
      const f = must(g.state.fields[field]);
      return f.ripeAt - f.sownAt;
    };
    const plain = growth([]);
    expect(growth(['cropRotation'])).toBe(Math.round(plain * 0.7));
  });

  it('leave a state that goes on the same after a JSON round trip', () => {
    const g = game(['forgedBlades1', 'chainMail1', 'towerGarrison1', 'reinforcedMasonry1']);
    g.building('stoneTower', 0, 20);
    const mine = g.spawn('swordsman', -3, 30);
    g.spawn('spearman', 3, 30, 'bob');
    g.step({ type: 'attackMove', unitIds: [mine], x: 3, z: 30 });
    g.run(10);
    const copy = JSON.parse(JSON.stringify(g.state)) as GameState;
    let other = copy;
    const restarted = createSimContext(g.world, copy);
    for (let i = 0; i < 100; i++) other = stepGame(restarted, other).state;
    g.run(100);
    expect(JSON.stringify(other)).toBe(JSON.stringify(g.state));
  });
});
