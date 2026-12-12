import { LOCAL_PLAYER } from '../../state/matchConfig';

/**
 * C.8a, the look spike (development only): with `?orcLook=1` every other player's village
 * is drawn as an orc village would be, so the look can be judged on a real match before
 * any Orc data exists. Orc buildings will be Hexagon-pack models with a multiplying tint
 * (`BuildingDefinition.tint`) and props of their own; this tests whether that reads as
 * Orcs. The spike is not part of the game: production builds never switch it on.
 */
export const ORC_LOOK_ON =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('orcLook');

/** What multiplies the model's colors (walls, stone, wood); the team color stays. */
export const ORC_TINT = '#a9785a';

/** Whether the look applies to a building of `owner`. */
export const orcLookFor = (owner: string | null): boolean =>
  ORC_LOOK_ON && owner !== null && owner !== LOCAL_PLAYER && owner !== 'monsters';
