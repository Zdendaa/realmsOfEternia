import { ORC_TINT } from '@roe/game-data';
import type { PlayerId } from '@roe/shared';

/**
 * How the Orcs' villages look (Phase C.8a/b): every building an orc player owns, the
 * economy and siege buildings it shares with the Humans too, is drawn with a multiplying
 * tint (`ORC_TINT`; the team color stays), and the client adds orc props around them
 * (`OrcProps`: stakes, tusk arches, banners, skull poles, bone racks, hides, spiked
 * walls). Cosmetic: nothing here is read by the simulation.
 */
export { ORC_TINT };

/** Who plays which faction (`GameState.factions`; absent in an all-Human match). */
export type Factions = Readonly<Record<PlayerId, string>> | undefined;

/** Whether `owner` plays the Orcs. */
export const isOrcOwner = (factions: Factions, owner: PlayerId | null): boolean =>
  owner !== null && factions?.[owner] === 'orc';

/** The tint of a building of `owner` that the look overrides, or undefined (its own). */
export const lookTint = (factions: Factions, owner: PlayerId | null): string | undefined =>
  isOrcOwner(factions, owner) ? ORC_TINT : undefined;
