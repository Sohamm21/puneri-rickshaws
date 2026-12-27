import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { MatchRoom } from './MatchRoom.js';

// The server that runs the rooms. Call `listen(port)` on it to open it.
export function createGameServer(options = {}) {
  const server = new Server({
    transport: new WebSocketTransport(),
    greet: false,
    ...options
  });
  server.define('match', MatchRoom);
  return server;
}
