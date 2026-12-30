import {
  BUILDINGS,
  buildingFacts,
  FACTION_IDS,
  FACTIONS,
  TECHNOLOGIES,
  techFacts,
  UNITS,
  type BuildingId,
  type TechId,
} from '@roe/game-data';
import { describe, expect, it } from 'vitest';
import { factionBuildingFacts, factionTechFacts } from './factionFacts';

const namesOf = (catalog: Readonly<Record<string, { name: string }>>) =>
  Object.entries(catalog).map(([id, { name }]) => [id, name] as const);

describe('faction tooltips', () => {
  it('promise the Orcs no Stone Tower and no Human technology', () => {
    expect(factionBuildingFacts('orc', 'woodenTower')).toEqual([]);
    const leads = factionTechFacts('orc', 'engineering').find((f) => f.label === 'Leads to');
    expect(leads?.text).toBe(TECHNOLOGIES.ballistics.name);
  });

  it('name only what the faction has, for everything it can see', () => {
    for (const faction of FACTION_IDS.filter((id) => FACTIONS[id].playable)) {
      const own = FACTIONS[faction] as unknown as Record<string, readonly string[]>;
      const foreign = [
        ...namesOf(BUILDINGS).filter(([id]) => !own.buildings?.includes(id)),
        ...namesOf(UNITS).filter(([id]) => !own.units?.includes(id)),
        ...namesOf(TECHNOLOGIES).filter(([id]) => !own.technologies?.includes(id)),
      ].map(([, name]) => name);
      const facts = [
        ...(own.buildings as BuildingId[]).flatMap((id) => factionBuildingFacts(faction, id)),
        ...(own.technologies as TechId[]).flatMap((id) => factionTechFacts(faction, id)),
      ].filter((f) => ['Upgrades to', 'Can become', 'Unlocks', 'Leads to'].includes(f.label));
      for (const fact of facts) {
        for (const name of fact.text.split(', ')) expect(foreign).not.toContain(name);
      }
    }
  });

  it('leave the Human tooltips as they were', () => {
    for (const id of FACTIONS.human.buildings) {
      expect(factionBuildingFacts('human', id)).toEqual(buildingFacts(id));
    }
    for (const id of FACTIONS.human.technologies) {
      expect(factionTechFacts('human', id)).toEqual(techFacts(id));
    }
  });
});
