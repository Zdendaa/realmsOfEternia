import {
  BUILDINGS,
  buildingFacts,
  FACTIONS,
  gateFor,
  prerequisitesOf,
  TECH_IDS,
  TECHNOLOGIES,
  techFacts,
  UNITS,
  unlocksOf,
  upgradesOf,
  type BuildingId,
  type Fact,
  type FactionId,
  type TechId,
  type UnitKind,
} from '@roe/game-data';

/**
 * The tooltips' facts, leaving out what the faction can never have: the Orcs' Wooden Tower
 * has no Stone Tower to become, and their Engineering leads to no Human technology.
 */

const has = <T extends string>(list: readonly string[], id: T) => list.includes(id);

/** The facts, with the named lines rewritten (a line with nothing left goes). */
function rewrite(facts: readonly Fact[], lines: Readonly<Record<string, readonly string[]>>) {
  return facts.flatMap((fact) => {
    const names = lines[fact.label];
    if (!names) return [fact];
    return names.length > 0 ? [{ label: fact.label, text: names.join(', ') }] : [];
  });
}

export function factionBuildingFacts(faction: FactionId, id: BuildingId): Fact[] {
  const buildings: readonly string[] = FACTIONS[faction].buildings;
  const named = (ids: readonly BuildingId[]) =>
    ids.filter((other) => has(buildings, other)).map((other) => BUILDINGS[other].name);
  const gate = gateFor(id);
  return rewrite(buildingFacts(id), {
    'Upgrades to': named(upgradesOf(id)),
    'Can become': named(gate ? [gate] : []),
  });
}

export function factionTechFacts(faction: FactionId, id: TechId): Fact[] {
  const { buildings, units, technologies } = FACTIONS[faction] as {
    buildings: readonly string[];
    units: readonly string[];
    technologies: readonly string[];
  };
  const unlocked = unlocksOf(id);
  return rewrite(techFacts(id), {
    Unlocks: [
      ...unlocked.buildings.filter((b) => has(buildings, b)).map((b) => BUILDINGS[b].name),
      ...unlocked.units.filter((u: UnitKind) => has(units, u)).map((u) => UNITS[u].name),
    ],
    'Leads to': TECH_IDS.filter(
      (tech) => has(technologies, tech) && prerequisitesOf(tech).includes(id),
    ).map((tech) => TECHNOLOGIES[tech].name),
  });
}
