import { HERO_RULES } from '@roe/game-data';
import { SIMULATION_TICK_RATE } from '@roe/shared';
import { describe, expect, it } from 'vitest';
import { applyHits, Hits } from '../combat/damage.js';
import { createUnit } from '../state/units.js';
import { maxHealthOf, regenerateHeroes } from './heroes.js';

const delay = HERO_RULES.regenDelaySeconds * SIMULATION_TICK_RATE;
const gain = (full: number) => Math.max(1, Math.floor((full * HERO_RULES.regenPercent) / 100));

/** Runs the recovery rule alone over the ticks [from, to). */
function recover(units: ReturnType<typeof createUnit>[], from: number, to: number) {
  for (let tick = from; tick < to; tick++) regenerateHeroes(units, tick, {});
}

const hero = () => createUnit(7, 'commander', 'alice', { x: 0, z: 0 });

describe('hero recovery', () => {
  it('starts only once the hero has not been hit for a while', () => {
    const unit = hero();
    const hits = new Hits();
    hits.add(unit.id, 100, 'blade', 'bob');
    applyHits([unit], hits, 1000);
    expect(unit.hero?.hurtAt).toBe(1000);
    const hurt = unit.health;
    recover([unit], 1000, 1000 + delay);
    expect(unit.health).toBe(hurt);
    recover([unit], 1000 + delay, 1000 + delay + SIMULATION_TICK_RATE);
    expect(unit.health).toBe(hurt + gain(maxHealthOf({}, unit)));
  });

  it('restores a share of full health each second, in whole points, up to full', () => {
    const unit = hero();
    const full = maxHealthOf({}, unit);
    unit.health = full - 3 * gain(full) - 1;
    const before = unit.health;
    recover([unit], 0, 3 * SIMULATION_TICK_RATE);
    expect(unit.health).toBe(before + 3 * gain(full));
    expect(Number.isInteger(unit.health)).toBe(true);
    recover([unit], 3 * SIMULATION_TICK_RATE, 20 * SIMULATION_TICK_RATE);
    expect(unit.health).toBe(full);
  });

  it('is for heroes only, and not for the dead', () => {
    const soldier = createUnit(1, 'swordsman', 'alice', { x: 0, z: 0 });
    soldier.health = 10;
    const dead = hero();
    dead.health = 0;
    dead.diedAt = 0;
    recover([soldier, dead], 500, 700);
    expect(soldier.health).toBe(10);
    expect(dead.health).toBe(0);
  });
});
