import { matchMaker, Room, ServerError } from '@colyseus/core';
import { ROOM } from '../shared/config.js';
import { cleanHorn } from '../shared/horns.js';
import {
  canStart,
  chooseHost,
  cleanName,
  countConnected,
  makeNameUnique,
  PHASES,
  ROOM_ERRORS
} from '../shared/room.js';
import { cleanTimeOfDay } from '../shared/timeOfDay.js';
import { releaseCode, reserveCode } from './roomCodes.js';
import { PlayerState, RoomState } from './roomState.js';

const DEFAULT_NAME = 'Rickshawala';
// Nobody sends more than a few messages a second from the lobby.
const MAX_MESSAGES_PER_SECOND = 20;

// Whether a room with this code is open.
async function isCodeInUse(code) {
  return (await matchMaker.query({ roomId: code })).length > 0;
}

// A private room for 2 to 6 friends. Its id is the code that they join with.
export class MatchRoom extends Room {
  maxClients = ROOM.maxPlayers;
  maxMessagesPerSecond = MAX_MESSAGES_PER_SECOND;

  async onCreate(options) {
    this.reservedCode = await reserveCode(isCodeInUse);
    if (!this.reservedCode) {
      throw new ServerError(ROOM_ERRORS.noFreeCode, 'no free room code');
    }
    this.roomId = this.reservedCode;
    this.state = new RoomState();
    this.state.phase = PHASES.lobby;
    this.state.hostId = '';
    this.state.timeOfDay = cleanTimeOfDay(options?.timeOfDay);
    await this.setPrivate(true);
    this.onMessage('start', (client) => this.startMatch(client));
  }

  // Everything a player sends is checked again here, whatever their page did. Nobody joins
  // halfway. This is refused here and not by locking the room, which looks the same as a full one.
  onJoin(client, options) {
    const { phase, players } = this.state;
    if (phase !== PHASES.lobby) {
      throw new ServerError(ROOM_ERRORS.driving, 'already driving');
    }
    const takenNames = [...players.values()].map(({ name }) => name);
    const player = new PlayerState();
    player.name = makeNameUnique(cleanName(options?.name) || DEFAULT_NAME, takenNames);
    player.horn = cleanHorn(options?.horn);
    player.isConnected = true;
    players.set(client.sessionId, player);
    this.updateHost();
  }

  // Phones lose their connection easily, so the seat is kept for a while. It still counts for a
  // full room, but not for the players needed to start.
  onDrop(client) {
    if (!this.setConnected(client, false)) return;
    const isInLobby = this.state.phase === PHASES.lobby;
    this.allowReconnection(
      client,
      isInLobby ? ROOM.lobbyReconnectTime : ROOM.reconnectTime
      // Fails when the time is up or the room closes. Colyseus then calls onLeave.
    ).catch(() => {});
  }

  onReconnect(client) {
    this.setConnected(client, true);
  }

  // The room goes on without somebody who leaves, or who did not come back in time.
  onLeave(client) {
    this.state.players.delete(client.sessionId);
    this.updateHost();
  }

  // Also called when opening the room failed, so its code is never lost.
  onDispose() {
    releaseCode(this.reservedCode);
  }

  // Notes whether a player is there. Returns false for somebody who never got a seat.
  setConnected(client, isConnected) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return false;
    player.isConnected = isConnected;
    this.updateHost();
    return true;
  }

  // Makes somebody else the host if the host is gone.
  updateHost() {
    this.state.hostId = chooseHost(this.state.players.entries(), this.state.hostId);
  }

  // Sends everybody onto the road.
  startMatch(client) {
    const { hostId, phase, players } = this.state;
    const connectedCount = countConnected(players.values());
    if (!canStart({ hostId, phase, connectedCount }, client.sessionId)) return;
    this.state.phase = PHASES.driving;
  }
}
