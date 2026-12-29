import type { IncomingMessage, ServerResponse } from 'node:http';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { GAMES_PATH, ROOM_NAME, type GameListing } from '@roe/sim';
import { MatchRoom } from './rooms/MatchRoom.js';

/** Commands for a large army are a few kilobytes. */
const MAX_PAYLOAD = 32 * 1024;

/** Every page may ask: the answers hold nothing private. */
function json(response: ServerResponse, body: unknown) {
  response.writeHead(200, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

/** The public games still in their lobby, newest first. */
async function publicGames(): Promise<GameListing[]> {
  const rooms = await matchMaker.query({ name: ROOM_NAME }, { createdAt: -1 });
  return rooms.flatMap((room) => {
    const listed = room.metadata as Omit<GameListing, 'code'> | undefined;
    return !room.private && listed?.seats ? [{ ...listed, code: room.roomId }] : [];
  });
}

export function createServer() {
  const server = new Server({
    transport: new WebSocketTransport({ maxPayload: MAX_PAYLOAD }),
    greet: false,
    // The host's health check, and what a page calls to wake a sleeping server.
    express: (app) => {
      app.get('/health', (_request: IncomingMessage, response: ServerResponse) => {
        json(response, { ok: true });
      });
      app.get(GAMES_PATH, async (_request: IncomingMessage, response: ServerResponse) => {
        json(response, await publicGames());
      });
    },
  });
  server.define(ROOM_NAME, MatchRoom);
  return server;
}
