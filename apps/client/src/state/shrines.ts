import type { PlayerId } from '@roe/shared';
import type { BuildingInstance, Shrines } from '@roe/sim';

/**
 * Buildings as they are drawn: a held shrine in its holder's colors. In the rules it stays
 * owned by no one (never attacked, never anyone's to tear down); only its look changes.
 * Returns the same array while no shrine is held.
 */
export function withShrineHolders<B extends BuildingInstance>(
  buildings: readonly B[],
  shrines: Shrines,
): readonly B[] {
  if (!Object.values(shrines).some((s) => s.owner !== null)) return buildings;
  return buildings.map((b) => {
    const owner = shrines[b.id]?.owner;
    return owner ? { ...b, ownerId: owner } : b;
  });
}

/** "id:holder" of every shrine: a selector that changes only when one changes hands. */
export const shrineHoldersKey = (shrines: Shrines) =>
  Object.entries(shrines)
    .map(([id, s]) => `${id}:${s.owner ?? ''}`)
    .join(',');

/**
 * What one shrine changing hands says, from the side of `local` (the player at this screen);
 * `label` names the others.
 */
export function shrineNews(
  previous: PlayerId | null,
  owner: PlayerId | null,
  local: PlayerId,
  label: (player: PlayerId | null) => string,
): string {
  if (owner === local) return 'You took the Shrine of Eternia!';
  if (previous === local) {
    return owner === null
      ? 'You lost the Shrine of Eternia'
      : `${label(owner)} took the Shrine of Eternia from you`;
  }
  return owner === null
    ? `${label(previous)} lost the Shrine of Eternia`
    : `${label(owner)} took the Shrine of Eternia`;
}
