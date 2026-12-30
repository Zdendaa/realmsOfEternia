import { BUILDINGS, FACTIONS, UNITS, type FactionId } from '@roe/game-data';

const { orcBoarPen, field, mill, bakery, palisade, woodenTower } = BUILDINGS;
const { peon, grunt, axethrower, wyvern } = UNITS;

/** What sets each faction apart, for whoever is choosing one. */
const FACTION_NOTES: Readonly<Record<FactionId, string>> = {
  human:
    `Builders and defenders. Food goes ${field.name} → ${mill.name} → ${bakery.name}: ` +
    'more to set up, more food per farm. Stone walls and several kinds of tower. ' +
    'Every soldier needs iron or gold.',
  orc:
    `A horde that attacks. ${orcBoarPen.name}s give food directly, so build several. ` +
    `Cheap ${peon.name.toLowerCase()}s, ${grunt.name}s and ${axethrower.name}s without ore, ` +
    `and ${wyvern.name}s. Defences are the ${palisade.name.toLowerCase()} and the ` +
    `${woodenTower.name} only: no stone.`,
};

/** A line for each faction among the seats. */
export function FactionNotes({ factions }: { factions: readonly FactionId[] }) {
  return (
    <ul className="setup-hints">
      {[...new Set(factions)].map((id) => (
        <li key={id}>
          <strong>{FACTIONS[id].name}:</strong> {FACTION_NOTES[id]}
        </li>
      ))}
    </ul>
  );
}
