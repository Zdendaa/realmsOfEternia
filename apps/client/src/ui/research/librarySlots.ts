import {
  FACTIONS,
  prerequisitesOf,
  TECH_IDS,
  TECHNOLOGIES,
  type FactionId,
  type TechId,
  type TechnologyDefinition,
} from '@roe/game-data';

/** One row of the Library: a technology, or a series of upgrades shown as its next tier. */
export type LibrarySlot = readonly TechId[];

const definitionOf = (tech: TechId): TechnologyDefinition => TECHNOLOGIES[tech];

/** The rows in table order of the technologies `faction`'s Library offers; a series takes one, where its first tier stands. */
export const librarySlotsOf = (faction: FactionId): readonly LibrarySlot[] => {
  const offered = TECH_IDS.filter((tech) =>
    (FACTIONS[faction].technologies as readonly string[]).includes(tech),
  );
  return offered.flatMap((tech) => {
    const series = definitionOf(tech).series;
    if (!series) return [[tech]];
    if (series.tier !== 1) return [];
    return [offered.filter((other) => definitionOf(other).series?.id === series.id)];
  });
};

/**
 * What a row shows: its first technology that is neither researched nor queued, or when
 * there is none its last one (queued or researched). `have`: the last researched one.
 */
export function slotState(slot: LibrarySlot, done: readonly TechId[], queue: readonly TechId[]) {
  const open = slot.find((t) => !done.includes(t) && !queue.includes(t));
  return {
    tech: open ?? (slot.at(-1) as TechId),
    have: [...slot].reverse().find((t) => done.includes(t)),
  };
}

export type TechStatus = 'locked' | 'available' | 'queued' | 'researching' | 'done';

/** Where a technology stands. One whose prerequisites are queued is available: it can follow them. */
export function techStatus(
  tech: TechId,
  done: readonly TechId[],
  queue: readonly TechId[],
): TechStatus {
  if (done.includes(tech)) return 'done';
  if (queue[0] === tech) return 'researching';
  if (queue.includes(tech)) return 'queued';
  const known = prerequisitesOf(tech).every((t) => done.includes(t) || queue.includes(t));
  return known ? 'available' : 'locked';
}

const TIER_NAMES = ['I', 'II', 'III', 'IV', 'V'];

/**
 * What the later tiers of a row need besides the tiers before them, as `II needs Engineering`
 * (a series that asks for a technology of another branch says so from its first tier).
 */
export function laterTierNeeds(slot: LibrarySlot): string[] {
  return slot.flatMap((tech) => {
    const { series, name } = definitionOf(tech);
    if (!series || series.tier === 1) return [];
    const own = new Set(slot);
    const outside = prerequisitesOf(tech).filter((t) => !own.has(t));
    return outside.length
      ? [
          `${TIER_NAMES[series.tier - 1] ?? name} needs ${outside.map((t) => definitionOf(t).name).join(', ')}`,
        ]
      : [];
  });
}
