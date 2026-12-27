import type { IncomingMessage, ServerResponse } from 'node:http';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { ROOM_NAME } from '@roe/sim';
import { MatchRoom } from './rooms/MatchRoom.js';

/** Commands for a large army are a few kilobytes. */
const MAX_PAYLOAD = 32 * 1024;

export function createServer() {
  const server = new Server({
    transport: new WebSocketTransport({ maxPayload: MAX_PAYLOAD }),
    greet: false,
    // The host's health check, and what a page calls to wake a sleeping server.
    express: (app) => {
      app.get('/health', (_request: IncomingMessage, response: ServerResponse) => {
        response.writeHead(200, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        });
        response.end(JSON.stringify({ ok: true }));
      });
    },
  });
  server.define(ROOM_NAME, MatchRoom);
  return server;
}
