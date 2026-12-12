import {
  AI_DIFFICULTIES,
  AI_PERSONALITIES,
  buildingOfRole,
  FACTIONS,
  unitOfRole,
  type AiBehavior,
  type AiDifficultyDefinition,
  type AiOverrides,
  type AiPersonalityDefinition,
  type AiPersonalityId,
  type AiWallDefinition,
  type BuildingId,
  type FactionDefinition,
  type FactionId,
  type TechId,
  type UnitKind,
} from '@roe/game-data';
import type { AiState } from './state.js';
import { isEndgame } from './timing.js';

/** A wall plan with the faction's own wall building. */
export type ResolvedWall = Omit<AiWallDefinition, 'building'> & { building: BuildingId };

/**
 * A personality as the managers read it: the personality's numbers and shares, with the
 * roles it names (the hall's tower upgrade, the front line's share...) turned into the
 * ids of the faction it plays, and the technologies that faction's Library offers it.
 */
export interface ResolvedPersonality extends Omit<
  AiPersonalityDefinition,
  'army' | 'siege' | 'buildOrder' | 'towerUpgrade' | 'wall'
> {
  army: Readonly<Partial<Record<UnitKind, number>>>;
  siege: Readonly<Partial<Record<UnitKind, number>>>;
  buildOrder: readonly BuildingId[];
  towerUpgrade: BuildingId | null;
  wall: ResolvedWall | null;
  research: readonly TechId[];
}

type PersonalityInput = AiPersonalityDefinition & { research?: readonly TechId[] };

/**
 * Turns a personality (with its seat's overrides already applied) into what `faction`
 * plays. A role the faction has no building or unit for is left out: a build order skips
 * it, an army share for it is dropped. For the Humans every role is today's id, so the
 * result is exactly what the managers read before there were factions.
 */
export function resolvePersonality(
  personality: PersonalityInput,
  faction: FactionId,
  id: AiPersonalityId,
): ResolvedPersonality {
  const { army, siege, buildOrder, towerUpgrade, wall, research, ...rest } = personality;
  const units = (shares: Readonly<Record<string, number>>) =>
    Object.fromEntries(
      Object.entries(shares).flatMap(([role, share]) => {
        const kind = unitOfRole(faction, role as Parameters<typeof unitOfRole>[1]);
        return kind === null ? [] : [[kind, share] as const];
      }),
    ) as Partial<Record<UnitKind, number>>;
  const upgrade = towerUpgrade === null ? null : buildingOfRole(faction, towerUpgrade);
  const wallBuilding = wall === null ? null : buildingOfRole(faction, wall.building);
  return {
    ...rest,
    army: units(army),
    siege: units(siege),
    buildOrder: buildOrder.flatMap((role) => buildingOfRole(faction, role) ?? []),
    towerUpgrade: upgrade,
    wall: wall && wallBuilding ? { ...wall, building: wallBuilding } : null,
    research: research ?? (FACTIONS[faction] as FactionDefinition).aiResearch[id],
  };
}

/**
 * The difficulty and personality a computer player plays by on `tick`: those of its seat,
 * changed by its seat's overrides, which have the last word; the personality as `faction`
 * plays it.
 */
export function playStyle(
  ai: Pick<AiState, 'difficulty' | 'personality' | 'overrides'>,
  tick: number,
  faction: FactionId,
): { difficulty: AiDifficultyDefinition; personality: ResolvedPersonality } {
  const own: AiDifficultyDefinition = AI_DIFFICULTIES[ai.difficulty];
  // In the endgame even the slowest builds at Normal's pace, or its economy starves.
  const { normal } = AI_DIFFICULTIES;
  const paced = isEndgame(tick)
    ? {
        ...own,
        maxSites: Math.max(own.maxSites, normal.maxSites),
        buildersPerSite: Math.max(own.buildersPerSite, normal.buildersPerSite),
        buildPauseSeconds: Math.min(own.buildPauseSeconds, normal.buildPauseSeconds),
      }
    : own;
  const overrides: AiOverrides['personality'] = ai.overrides?.personality;
  return {
    difficulty: { ...paced, ...ai.overrides?.difficulty },
    personality: resolvePersonality(
      { ...AI_PERSONALITIES[ai.personality], ...overrides },
      faction,
      ai.personality,
    ),
  };
}

/** Whether its seat has switched `behavior` off. */
export const isOff = (ai: Pick<AiState, 'overrides'>, behavior: AiBehavior) =>
  ai.overrides?.off?.includes(behavior) ?? false;
