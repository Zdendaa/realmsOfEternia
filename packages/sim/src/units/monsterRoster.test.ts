import {
  AI_UNIT_STRENGTH,
  FACTIONS,
  UNITS,
  type UnitDefinition,
  type UnitKind,
} from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { maxCrossReach } from '../world/landRoutes.js';

/**
 * C.1 added units (orcs, the dragon) to the catalog. Anything that loops over `UNITS`
 * must give the same answer for the human content, so the old maps and tournaments play
 * on unchanged. These are the loops that exist (found by searching for `Object.keys` /
 * `values` / `entries` of `UNITS`): tech unlocks (a unit with no `requires` is in none), `maxCrossReach`, the AI strength table,
 * and the tooltip/test lists that filter by `controllable`.
 */
const MONSTERS: readonly UnitKind[] = ['orcGrunt', 'orcThrower', 'orcBrute', 'dragon'];

describe('monster units next to the human roster', () => {
  it('are never trained, paid for, researched or commanded', () => {
    for (const kind of MONSTERS) {
      const unit: UnitDefinition = UNITS[kind];
      expect(unit.controllable).toBe(false);
      expect(unit.combat.armorClass).toBe('monster');
      expect('trainTime' in unit).toBe(false);
      expect('requires' in unit).toBe(false);
      expect(unit.cost).toEqual({});
      expect(unit.bounty).toBeDefined();
    }
  });

  it('keep the cross reach (what Shrine Isles water must be wider than) at the abilities’ 28', () => {
    expect(maxCrossReach()).toBe(28);
  });

  it('leave the computer players’ strengths of the human units as they were', () => {
    const human = Object.fromEntries(
      Object.entries(AI_UNIT_STRENGTH).filter(
        ([kind]) =>
          (FACTIONS.human.units as readonly string[]).includes(kind) || kind.startsWith('skeleton'),
      ),
    );
    expect(human).toEqual({
      serf: 0,
      worker: 0,
      swordsman: 12,
      spearman: 9,
      archer: 8,
      ram: 8,
      catapult: 12,
      commander: 32,
      archmage: 26,
      pathfinder: 26,
      skeletonWarrior: 11,
      skeletonMinion: 5,
      skeletonArcher: 8,
    });
  });
});
