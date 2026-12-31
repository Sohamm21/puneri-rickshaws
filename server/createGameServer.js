import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { LINE } from '../shared/config.js';
import { MatchRoom } from './MatchRoom.js';

// Closes the old line of a page that comes back on a new one. A phone that changes its network leaves a dead line behind,
// and the page would have to wait until the server notices that.
function closeOldLine({ url }) {
  const { pathname, searchParams } = new URL(url);
  const token = searchParams.get('reconnectionToken');
  const room = token && matchMaker.getLocalRoomById(pathname.split('/').at(-1));
  if (room) room.checkReconnectionToken(token);
}

// The server that runs the rooms. Call `listen(port)` on it to open it.
export function createGameServer(options = {}) {
  const server = new Server({
    transport: new WebSocketTransport({
      pingInterval: LINE.serverPing.pause * 1000,
      pingMaxRetries: LINE.serverPing.mostMissing,
      beforeUpgrade: closeOldLine
    }),
    greet: false,
    ...options
  });
  server.define('match', MatchRoom);
  return server;
}
