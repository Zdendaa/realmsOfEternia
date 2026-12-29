/** The server's list of public games, and whether this build could join one. */
import { GAMES_PATH, type GameListing } from '@roe/sim';
import { SERVER_URL, VERSIONS } from './config';

/** The server's address for plain HTTP requests (`ws` → `http`). */
export const httpUrl = (path: string, server = SERVER_URL ?? '') =>
  `${server.replace(/^ws/, 'http').replace(/\/$/, '')}${path}`;

export async function fetchGames(): Promise<GameListing[]> {
  const answer = await fetch(httpUrl(GAMES_PATH), { signal: AbortSignal.timeout(10_000) });
  if (!answer.ok) throw new Error(`games: ${answer.status}`);
  return (await answer.json()) as GameListing[];
}

export const sameBuild = ({ versions }: Pick<GameListing, 'versions'>) =>
  versions.protocol === VERSIONS.protocol &&
  versions.build === VERSIONS.build &&
  versions.save === VERSIONS.save;
