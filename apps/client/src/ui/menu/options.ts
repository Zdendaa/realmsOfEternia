import { FACTION_IDS, FACTIONS } from '@roe/game-data';

export const named = <T extends string>(catalog: Readonly<Record<T, { name: string }>>) =>
  (Object.keys(catalog) as T[]).map((id) => [id, catalog[id].name] as const);

/** The factions that can be played (the interface leaves out those that are data only). */
export const FACTION_OPTIONS = FACTION_IDS.filter((id) => FACTIONS[id].playable).map(
  (id) => [id, FACTIONS[id].name] as const,
);

export const TEAMS = ['1', '2', '3', '4'].map((t) => [t, `Team ${t}`] as const);
