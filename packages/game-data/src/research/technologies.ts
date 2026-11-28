import type { ResourceCost } from '../resources/definitions.js';

/** How the Library panel groups technologies. */
export type TechBranch = 'military' | 'defense' | 'economy';

export interface TechnologyDefinition {
  id: string;
  name: string;
  description: string;
  branch: TechBranch;
  /** Paid from the stock when it is queued at a Library. */
  cost: ResourceCost;
  /** Seconds of research once it is first in its Library's queue. */
  researchTime: number;
  /** Technologies that must be researched first (all of them). */
  requires?: readonly string[];
}

/**
 * The technology tree. What a technology unlocks is written on the unlocked building or
 * unit (its `requires`), never here, so there is one source of truth; `unlocksOf` reads it
 * back. Researched once per player, kept for the rest of the game.
 */
export const TECHNOLOGIES = {
  masonry: {
    id: 'masonry',
    name: 'Masonry',
    description: 'Cut stone for building: stone walls, stone gates and stone towers.',
    branch: 'defense',
    cost: { stone: 8, gold: 2 },
    researchTime: 40,
  },
  engineering: {
    id: 'engineering',
    name: 'Engineering',
    description: 'Siege engines: the Siege Workshop and battering rams.',
    branch: 'military',
    cost: { wood: 10, iron: 2, gold: 3 },
    researchTime: 50,
  },
  ballistics: {
    id: 'ballistics',
    name: 'Ballistics',
    description: 'Throwing arms and counterweights: catapults.',
    branch: 'military',
    cost: { wood: 8, iron: 4, gold: 4 },
    researchTime: 50,
    requires: ['engineering'],
  },
  mechanics: {
    id: 'mechanics',
    name: 'Mechanics',
    description: 'Windlasses and steel bows: the crossbow tower.',
    branch: 'defense',
    cost: { wood: 6, iron: 4, gold: 3 },
    researchTime: 45,
    requires: ['masonry'],
  },
  arcaneStudies: {
    id: 'arcaneStudies',
    name: 'Arcane Studies',
    description: 'Bound magic in stone: the magic tower.',
    branch: 'defense',
    cost: { stone: 6, gold: 8 },
    researchTime: 45,
    requires: ['masonry'],
  },
  alchemy: {
    id: 'alchemy',
    name: 'Alchemy',
    description: 'Burning oils and powders: the fire tower.',
    branch: 'defense',
    cost: { wood: 6, iron: 3, gold: 4 },
    researchTime: 45,
    requires: ['masonry'],
  },
} as const satisfies Record<string, TechnologyDefinition>;

export type TechId = keyof typeof TECHNOLOGIES;

export const TECH_IDS = Object.keys(TECHNOLOGIES) as readonly TechId[];

/** Narrows an arbitrary string (e.g. from a network message) to a known technology id. */
export function isTechId(value: unknown): value is TechId {
  return typeof value === 'string' && Object.hasOwn(TECHNOLOGIES, value);
}

/** The technologies `tech` needs first (directly). */
export const prerequisitesOf = (tech: TechId): readonly TechId[] =>
  ((TECHNOLOGIES[tech] as TechnologyDefinition).requires ?? []) as readonly TechId[];

/** Rules of research at the Library. */
export const RESEARCH_RULES = {
  /** Most technologies queued at once (the one in research included). */
  queueLimit: 3,
} as const;
