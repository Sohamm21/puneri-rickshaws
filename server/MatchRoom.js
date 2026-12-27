import { matchMaker, Room } from '@colyseus/core';
import { ROOM } from '../shared/config.js';
import { cleanHorn } from '../shared/horns.js';
import { canStart, cleanName, createCode, PHASES } from '../shared/room.js';
import { cleanTimeOfDay } from '../shared/timeOfDay.js';
import { PlayerState, RoomState } from './roomState.js';

const DEFAULT_NAME = 'Rickshawala';
// Nobody sends more than a few messages a second from the lobby.
const MAX_MESSAGES_PER_SECOND = 20;

// Finds a code that no open room is using.
async function findFreeCode() {
  let code = createCode();
  while ((await matchMaker.query({ roomId: code })).length > 0) code = createCode();
  return code;
}

// A private room for 2 to 6 friends. Its id is the code that they join with.
export class MatchRoom extends Room {
  maxClients = ROOM.maxPlayers;
  maxMessagesPerSecond = MAX_MESSAGES_PER_SECOND;

  async onCreate(options) {
    this.roomId = await findFreeCode();
    this.state = new RoomState();
    this.state.phase = PHASES.lobby;
    this.state.hostId = '';
    this.state.timeOfDay = cleanTimeOfDay(options?.timeOfDay);
    await this.setPrivate(true);
    this.onMessage('start', (client) => this.startMatch(client));
  }

  // Everything a player sends is checked again here, whatever their page did.
  onJoin(client, options) {
    const player = new PlayerState();
    player.name = cleanName(options?.name) || DEFAULT_NAME;
    player.horn = cleanHorn(options?.horn);
    player.isConnected = true;
    this.state.players.set(client.sessionId, player);
    if (!this.state.hostId) this.state.hostId = client.sessionId;
  }

  // Phones lose their connection easily, so the seat is kept for a while.
  onDrop(client) {
    this.state.players.get(client.sessionId).isConnected = false;
    this.allowReconnection(client, ROOM.reconnectTime);
  }

  onReconnect(client) {
    this.state.players.get(client.sessionId).isConnected = true;
  }

  // The room goes on without somebody who leaves. The next player takes over from the host.
  onLeave(client) {
    const { players } = this.state;
    players.delete(client.sessionId);
    if (this.state.hostId !== client.sessionId) return;
    this.state.hostId = [...players.keys()][0] ?? '';
  }

  // Sends everybody onto the road and stops others from joining halfway.
  async startMatch(client) {
    const { hostId, phase, players } = this.state;
    if (!canStart({ hostId, phase, playerCount: players.size }, client.sessionId)) return;
    this.state.phase = PHASES.driving;
    await this.lock();
  }
}
