import { NET_PROTOCOL, SAVE_VERSION, type Versions } from '@roe/sim';

/**
 * The relay server: `VITE_SERVER_URL` (`wss://…`), a local one in development. Null: this
 * build has no multiplayer and the menu doesn't offer it.
 */
export const SERVER_URL: string | null =
  import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? 'ws://localhost:2567' : null);

/** What the server compares: both players must run the same build. */
export const VERSIONS: Versions = {
  protocol: NET_PROTOCOL,
  build: __BUILD_ID__,
  save: SAVE_VERSION,
};
