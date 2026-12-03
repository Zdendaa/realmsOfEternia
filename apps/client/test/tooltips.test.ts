import {
  buildingFacts,
  BUILDINGS,
  techFacts,
  TECHNOLOGIES,
  UNITS,
  type BuildingDefinition,
} from '@roe/game-data';
import { describe, expect, it } from 'vitest';

const buildings = Object.values(BUILDINGS) as BuildingDefinition[];

describe('tooltip data', () => {
  it('describes every building, commanded unit and technology in one sentence', () => {
    const units = Object.values(UNITS).filter((u) => u.controllable);
    for (const { id, description } of [...buildings, ...units, ...Object.values(TECHNOLOGIES)]) {
      expect(description, id).toMatch(/^[^.!?]+\.$/);
    }
  });

  it('puts every buildable building into a group of the menu', () => {
    for (const { id, buildable, category } of buildings) {
      if (buildable) expect(category, id).toBeDefined();
    }
  });

  it('reads what buildings and technologies lead to from the rules', () => {
    expect(buildingFacts('barracks')).toEqual([{ label: 'Trains', text: 'Swordsman, Spearman' }]);
    expect(buildingFacts('goldMine')).toEqual([
      { label: 'Produces', text: '1 Gold from 1 Food' },
      { label: 'Place on', text: 'Gold deposit' },
    ]);
    expect(techFacts('engineering')[0]).toEqual({
      label: 'Unlocks',
      text: 'Siege Workshop, Battering Ram',
    });
  });
});
