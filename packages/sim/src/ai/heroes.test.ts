import {
  abilityOf,
  AI_DIFFICULTIES,
  AI_RULES,
  HERO_IDS,
  HERO_RULES,
  HEROES,
  type AiDifficultyId,
  type HeroId,
} from '@roe/game-data';
import { SIMULATION_TICK_RATE, type EntityId, type Vec2 } from '@roe/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Grave } from '../heroes/graves.js';
import { levelFor, maxHealthOf } from '../heroes/heroes.js';
import type { UnitInstance } from '../state/units.js';
import { play, setupOf, type Play } from '../test/aiMatch.js';
import { rallyPoint } from './targets.js';

vi.setConfig({ testTimeout: 60_000 });

const seconds = (s: number) => Math.round(s * SIMULATION_TICK_RATE);
/** Open ground north of the middle, far from every village and camp. */
const FIELD: Vec2 = { x: 40, z: -40 };

/** A computer player whose own heroes are gone, so a test places the ones it means. */
function game(difficulty: AiDifficultyId = 'normal') {
  const match = play(setupOf([[difficulty, 'balanced']]));
  match.state = { ...match.state, units: match.state.units.filter((u) => !u.hero) };
  return match;
}

const patch = (match: Play, id: EntityId, change: Partial<UnitInstance>) => {
  match.state = {
    ...match.state,
    units: match.state.units.map((u) => (u.id === id ? { ...u, ...change } : u)),
  };
};

const unit = (match: Play, id: EntityId) => {
  const found = match.state.units.find((u) => u.id === id);
  if (!found) throw new Error(`no unit ${id}`);
  return found;
};

/** Gives `player` a hero of `type` at `level`, at full health. */
function addHero(match: Play, type: HeroId, at: Vec2, level = 1) {
  const [id] = match.add('ai-1', type, 1, at) as [EntityId];
  const experience = HERO_RULES.levelExperience[level - 1] ?? 0;
  const hero = { level: levelFor(experience), experience, cooldowns: {}, hurtAt: null };
  patch(match, id, { hero });
  patch(match, id, { health: maxHealthOf({}, unit(match, id)) });
  return id;
}

/** The abilities `player` would use on its next turn. */
const castsOf = (match: Play) =>
  match
    .ordersOf('ai-1')
    .flatMap((c) => (c.command.type === 'useAbility' ? [c.command.ability] : []));

describe('using abilities', () => {
  /** An Archmage with `foes` enemies bunched within a fireball's reach. */
  function facing(difficulty: AiDifficultyId, foes: number, spread = 1) {
    const match = game(difficulty);
    const hero = addHero(match, 'archmage', FIELD);
    for (let i = 0; i < foes; i++) {
      // In a bunch, or `spread` apart in a line.
      match.add('human', 'spearman', 1, { x: FIELD.x + 8, z: FIELD.z - 4 + i * spread });
    }
    return { match, hero };
  }

  it('casts an area spell at enemies bunched in reach, and it takes effect', () => {
    const { match, hero } = facing('normal', 3);
    expect(castsOf(match)).toEqual(['fireball']);
    match.run(seconds(3));
    expect(unit(match, hero).hero?.cooldowns.fireball).toBeGreaterThan(0);
    expect(match.refused).toEqual([]);
  });

  it('saves it when there is only one enemy to catch', () => {
    expect(castsOf(facing('normal', 1).match)).toEqual([]);
  });

  it('waits for a bigger catch on Hard than on Normal', () => {
    // Four enemies strung out, so that one blast catches two of them.
    const radius = abilityOf('fireball').radius;
    expect(castsOf(facing('normal', 4, radius * 1.6).match)).toEqual([]);
    const pairs = (difficulty: AiDifficultyId) => {
      const match = game(difficulty);
      addHero(match, 'archmage', FIELD);
      for (const z of [-5, -4, 4, 5]) {
        match.add('human', 'spearman', 1, { x: FIELD.x + 8, z: FIELD.z + z });
      }
      return castsOf(match);
    };
    expect(pairs('normal')).toEqual(['fireball']);
    expect(pairs('hard')).toEqual([]);
  });

  it('never uses one on Easy', () => {
    expect(castsOf(facing('easy', 5).match)).toEqual([]);
  });

  it('boosts its own once enough of them are fighting', () => {
    const match = game();
    addHero(match, 'commander', FIELD);
    const own = match.add('ai-1', 'swordsman', 4, { x: FIELD.x + 2, z: FIELD.z });
    match.add('human', 'spearman', 4, { x: FIELD.x + 6, z: FIELD.z });
    expect(castsOf(match)).toEqual([]);
    for (const id of own) {
      const combat = unit(match, id).combat;
      if (combat) patch(match, id, { combat: { ...combat, targetId: 1 } });
    }
    expect(castsOf(match)).toEqual(['rally']);
  });

  it('heals only when there is enough to heal', () => {
    const match = game();
    const hero = addHero(match, 'archmage', FIELD, 5);
    const own = match.add('ai-1', 'swordsman', 3, { x: FIELD.x + 2, z: FIELD.z });
    expect(castsOf(match)).toEqual([]);
    for (const id of [...own, hero]) patch(match, id, { health: 40 });
    expect(castsOf(match)).toContain('massHeal');
  });

  it('works from what abilities do, so another hero’s are used too', () => {
    const match = game();
    addHero(match, 'shaman', FIELD, 1);
    match.add('human', 'spearman', 4, { x: FIELD.x + 9, z: FIELD.z });
    expect(castsOf(match)).toEqual(['lightning']);
  });
});

describe('falling back when hurt', () => {
  /** A hero out in the field with this share of its health. */
  function hurt(difficulty: AiDifficultyId, share: number) {
    const match = game(difficulty);
    const hero = addHero(match, 'commander', FIELD);
    patch(match, hero, { health: Math.floor(maxHealthOf({}, unit(match, hero)) * share) });
    return { match, hero };
  }
  const falls = (match: Play, hero: EntityId) =>
    match
      .ordersOf('ai-1')
      .some((c) => c.command.type === 'moveUnits' && c.command.unitIds.includes(hero));

  it('sends a badly hurt hero home; Hard sooner than Normal, Easy never', () => {
    const share =
      (AI_DIFFICULTIES.normal.heroRetreatShare + AI_DIFFICULTIES.hard.heroRetreatShare) / 2;
    const hard = hurt('hard', share);
    expect(falls(hard.match, hard.hero)).toBe(true);
    const normal = hurt('normal', share);
    expect(falls(normal.match, normal.hero)).toBe(false);
    const dying = hurt('normal', 0.2);
    expect(falls(dying.match, dying.hero)).toBe(true);
    const easy = hurt('easy', 0.1);
    easy.match.run(seconds(4));
    expect(easy.match.state.ai['ai-1']?.army.resting).toEqual([]);
  });

  it('leaves it out of the army until it has recovered', () => {
    const { match, hero } = hurt('normal', 0.2);
    match.add('ai-1', 'swordsman', 10, rallyPoint(match.hall('ai-1')));
    match.run(seconds(5));
    expect(match.state.ai['ai-1']?.army.resting).toEqual([hero]);
    expect(match.state.ai['ai-1']?.army.mission?.units ?? []).not.toContain(hero);
    // Walking home, out of harm, it recovers and rejoins.
    match.run(seconds(120), (s) => s.ai['ai-1']?.army.resting.length === 0);
    expect(match.state.ai['ai-1']?.army.resting).toEqual([]);
    expect(unit(match, hero).health).toBeGreaterThanOrEqual(
      maxHealthOf({}, unit(match, hero)) * AI_RULES.heroReturnShare,
    );
    expect(match.refused).toEqual([]);
  });
});

describe('reviving a fallen hero', () => {
  const GRAVE_ID = 7000;
  function fallen(match: Play, at: Vec2) {
    const grave: Grave = {
      id: GRAVE_ID,
      hero: 'commander',
      ownerId: 'ai-1',
      x: at.x,
      z: at.z,
      state: { level: 3, experience: 250, cooldowns: {}, hurtAt: null },
      progress: 0,
    };
    match.state = { ...match.state, graves: [grave] };
  }
  const revives = (match: Play) =>
    match.given.flatMap((g) => (g.command.type === 'revive' ? [g.command] : []));
  const back = (match: Play) => match.state.units.some((u) => u.id === GRAVE_ID);
  const nearHome = (match: Play) => rallyPoint(match.hall('ai-1'), 20);

  it('sends one serf to a grave near home, and the hero comes back', () => {
    const match = game();
    fallen(match, nearHome(match));
    match.run(seconds(90), () => back(match));
    expect(back(match)).toBe(true);
    expect(revives(match).every((c) => c.unitIds.length === 1)).toBe(true);
    expect(match.refused).toEqual([]);
  });

  it('waits out its difficulty’s delay first', () => {
    for (const difficulty of ['normal', 'hard'] as const) {
      const match = game(difficulty);
      fallen(match, nearHome(match));
      const delay = seconds(AI_DIFFICULTIES[difficulty].reviveDelaySeconds);
      match.run(Math.max(0, delay - seconds(2)));
      expect(revives(match), difficulty).toEqual([]);
      match.run(seconds(5));
      expect(revives(match).length, difficulty).toBeGreaterThan(0);
    }
  });

  it('does not walk into enemies for it', () => {
    const match = game('hard');
    const at = nearHome(match);
    fallen(match, at);
    match.add('human', 'ram', 3, { x: at.x + 5, z: at.z });
    match.run(seconds(10));
    expect(revives(match)).toEqual([]);
  });

  it('sends a few soldiers to a grave far from home', () => {
    const match = game('hard');
    match.add('ai-1', 'swordsman', 5, rallyPoint(match.hall('ai-1')));
    fallen(match, FIELD);
    // So that the soldiers aren't off on an expedition of their own.
    const ai = match.state.ai['ai-1'];
    if (ai) match.remember('ai-1', { army: { ...ai.army, failed: { 2: 99, 3: 99 } } });
    match.run(seconds(120), () => back(match));
    expect(revives(match)[0]?.unitIds).toHaveLength(AI_RULES.reviveEscort);
    expect(back(match)).toBe(true);
    expect(match.refused).toEqual([]);
  });

  it('gives up when enemies show, and tries again later', () => {
    const match = game('hard');
    const at = nearHome(match);
    fallen(match, at);
    match.run(seconds(3));
    expect(match.state.ai['ai-1']?.army.reviving?.units.length).toBe(1);
    const raiders = match.add('human', 'ram', 3, { x: at.x + 6, z: at.z });
    match.run(seconds(3));
    const paused = match.state.ai['ai-1']?.army.reviving;
    expect(paused?.units).toEqual([]);
    expect(paused?.retryAt).toBeGreaterThan(match.state.tick);
    // The pause runs out even while it waits (it doesn't start over at every look).
    match.state = {
      ...match.state,
      units: match.state.units.filter((u) => !raiders.includes(u.id)),
    };
    match.run(seconds(AI_RULES.revivePauseSeconds + AI_RULES.dangerMemorySeconds + 60), () =>
      back(match),
    );
    expect(back(match)).toBe(true);
  });
});

describe('a whole match with heroes', () => {
  const match = play(
    setupOf([
      ['easy', 'balanced'],
      ['normal', 'aggressive'],
      ['hard', 'defensive'],
    ]),
  );
  let rested = 0;
  for (let i = 0; i < seconds(18 * 60); i++) {
    match.run(1);
    if (Object.values(match.state.ai).some((ai) => ai.army.resting.length > 0)) rested++;
  }
  const casters = new Set(
    match.given.flatMap((g) => (g.command.type === 'useAbility' ? [g.player] : [])),
  );

  it('has Normal and Hard cast, never Easy', () => {
    expect([...casters].sort()).toEqual(['ai-2', 'ai-3']);
  });

  it('has hurt heroes rest', () => {
    expect(rested).toBeGreaterThan(0);
  });

  it('gives no command the rules refuse', () => {
    expect(match.refused).toEqual([]);
  });
});

describe('every ability has a use the computer finds', () => {
  const all = HERO_IDS.flatMap((hero) =>
    HEROES[hero].abilities.map((ability) => [ability, hero] as const),
  );

  it.each(all)('%s', (ability, type) => {
    const match = game();
    // At the level that unlocks it, so nothing stronger is in the way.
    const hero = addHero(match, type, FIELD, abilityOf(ability).level);
    const own = match.add('ai-1', 'swordsman', 3, { x: FIELD.x + 1, z: FIELD.z + 2 });
    match.add('human', 'spearman', 4, { x: FIELD.x + 1.5, z: FIELD.z });
    for (const id of own) {
      const combat = unit(match, id).combat;
      if (combat) patch(match, id, { combat: { ...combat, targetId: 1 } });
    }
    // Healing wants something to heal.
    if (abilityOf(ability).effects.some((e) => e.kind === 'heal')) {
      for (const id of [...own, hero]) patch(match, id, { health: 20 });
    }
    expect(castsOf(match)).toEqual([ability]);
  });
});

describe('ground-only abilities', () => {
  it('are not spent on enemies in the air', () => {
    const match = game();
    addHero(match, 'warchief', FIELD, 3);
    match.add('human', 'wyvern', 4, { x: FIELD.x + 0.5, z: FIELD.z });
    expect(castsOf(match)).toEqual([]);
  });
});
