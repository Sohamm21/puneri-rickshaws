import { matchMaker, Room, ServerError } from '@colyseus/core';
import {
  MOVES,
  ROOM,
  STREET_SHARING,
  TRAFFIC_SHARING,
  CROSSER_SHARING
} from '../shared/config.js';
import { cleanHorn } from '../shared/horns.js';
import { loadMap } from '../shared/maps/index.js';
import { createTravelCheck } from '../shared/moveRules.js';
import { packPlace, readMove, unpackMove } from '../shared/moves.js';
import {
  canPlayAgain,
  canStart,
  chooseHost,
  cleanName,
  countConnected,
  isEverybodyReady,
  makeNameUnique,
  PHASES,
  ROOM_ERRORS
} from '../shared/room.js';
import { findStartSlots } from '../shared/street/startSlots.js';
import { readKnockdown } from '../shared/people/knockdownMessage.js';
import { cleanTimeOfDay } from '../shared/timeOfDay.js';
import { packCrash, readCrash } from '../shared/traffic/crashMessage.js';
import { createAccidentLimit } from '../shared/traffic/crashRules.js';
import { createRoomMatch } from './roomMatch.js';
import { releaseCode, reserveCode } from './roomCodes.js';
import { PlayerState, RoomState } from './roomState.js';
import { createRoomStreet } from './roomStreet.js';

const DEFAULT_NAME = 'Rickshawala';
// Built once, before anybody plays, because it takes a second or two.
const map = loadMap();
const startSlots = findStartSlots(map, ROOM.maxPlayers);

// Seconds on a clock that never jumps.
const getNow = () => performance.now() / 1000;

// Whether a room with this code is open.
async function isCodeInUse(code) {
  return (await matchMaker.query({ roomId: code })).length > 0;
}

// A private room for 2 to 6 friends. Its id is the code that they join with.
export class MatchRoom extends Room {
  maxClients = ROOM.maxPlayers;
  maxMessagesPerSecond = ROOM.mostMessagesPerSecond;
  // What only the server knows about each driver, by their id: { travel, hornAt, putBackAt,
  // canCrash, canKnockDown }.
  drivers = new Map();
  // The traffic and the people on the road, from the start of the match.
  street = null;
  // The passengers and the money, until everybody goes back to the lobby.
  match = null;
  // Ends the wait for somebody who loads for too long. Only set while the room is loading.
  loadLimit = null;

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
    this.onMessage('ready', (client) => this.setReady(client));
    this.onMessage('move', (client, message) => this.movePlayer(client, message));
    this.onMessage('horn', (client) => this.soundHorn(client));
    this.onMessage('crash', (client, message) => this.crashInto(client, message));
    this.onMessage('knockdown', (client, message) => this.knockDown(client, message));
    this.onMessage('quote', (client, option) =>
      this.match?.quote(client.sessionId, option)
    );
    this.onMessage('pothole', (client, index) =>
      this.match?.hitPothole(client.sessionId, index)
    );
    this.onMessage('sync', (client) => this.tellAgain(client));
    this.onMessage('again', (client) => this.returnToLobby(client));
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
    player.isReady = false;
    player.horns = 0;
    players.set(client.sessionId, player);
    this.updateHost();
  }

  // Phones lose their connection easily, so the seat is kept for a while. It still counts for a
  // full room, but not for the players needed to start.
  onDrop(client) {
    if (!this.setConnected(client, false)) return;
    const player = this.state.players.get(client.sessionId);
    // Everybody sees them stand where they were last.
    player.speed = 0;
    // They may have reloaded the page, and then the street has to load again.
    player.isReady = false;
    const { phase } = this.state;
    const isOnTheWay = phase === PHASES.loading || phase === PHASES.driving;
    this.allowReconnection(
      client,
      isOnTheWay ? ROOM.reconnectTime : ROOM.lobbyReconnectTime
      // Fails when the time is up or the room closes. Colyseus then calls onLeave.
    ).catch(() => {});
  }

  onReconnect(client) {
    this.setConnected(client, true);
  }

  // The room goes on without somebody who leaves, or who did not come back in time.
  onLeave(client) {
    this.state.players.delete(client.sessionId);
    this.drivers.delete(client.sessionId);
    // They stay in the result of a match that is over.
    if (this.state.phase === PHASES.driving) this.match.leave(client.sessionId);
    this.updateHost();
    this.driveWhenReady();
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

  // Notes that somebody's page has loaded the street, which can be long before the match.
  setReady(client) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    player.isReady = true;
    this.driveWhenReady();
  }

  // Gets the match going when the host says so. It waits for everybody to load the street, but not
  // for ever.
  startMatch(client) {
    const { hostId, phase, players } = this.state;
    const connectedCount = countConnected(players.values());
    if (!canStart({ hostId, phase, connectedCount }, client.sessionId)) return;
    // Nobody waits for a player who was away already.
    for (const player of players.values()) if (!player.isConnected) player.isReady = true;
    this.state.phase = PHASES.loading;
    this.loadLimit = this.clock.setTimeout(
      () => this.startDriving(),
      ROOM.loadTime * 1000
    );
    this.driveWhenReady();
  }

  // Ends the loading as soon as nobody has to be waited for.
  driveWhenReady() {
    const { phase, players } = this.state;
    if (phase === PHASES.loading && isEverybodyReady(players.values()))
      this.startDriving();
  }

  // Sends everybody onto the road, each to a place of their own.
  startDriving() {
    this.loadLimit.clear();
    this.loadLimit = null;
    [...this.state.players].forEach(([id, player], i) => {
      player.assign(packPlace(startSlots[i]));
      const travel = createTravelCheck(map, getNow());
      this.drivers.set(id, {
        travel,
        hornAt: -Infinity,
        putBackAt: -Infinity,
        canCrash: createAccidentLimit(TRAFFIC_SHARING.crash),
        canKnockDown: createAccidentLimit(CROSSER_SHARING.knockdown)
      });
    });
    this.state.phase = PHASES.driving;
    this.runMatch();
  }

  // Runs the street and the match until its time is up. Everybody gets all of the street each
  // time, so whoever comes back needs nothing else.
  runMatch() {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const { players } = this.state;
    const names = [...players].map(([id, { name }]) => ({ id, name }));
    this.street = createRoomStreet(map, {
      seed,
      startSlots,
      timeOfDay: this.state.timeOfDay
    });
    this.match = createRoomMatch(map, { seed, players: names });
    let lastTime = getNow();
    this.setTimestep(() => {
      const now = getNow();
      const rickshaws = [...players.values()].map(unpackMove);
      this.street.advance(now - lastTime, { rickshaws });
      this.match.update(now - lastTime, this.getPlaces());
      lastTime = now;
      this.broadcastBytes('street', this.street.pack());
      this.match.share(this.clients);
      if (this.match.isOver()) this.endMatch();
    }, 1000 / STREET_SHARING.perSecond);
  }

  // Where everybody drives who has not lost the connection, by their id.
  getPlaces() {
    const there = [...this.state.players].filter(([, { isConnected }]) => isConnected);
    return new Map(there.map(([id, player]) => [id, unpackMove(player)]));
  }

  // Stops the street and shows everybody the result.
  endMatch() {
    this.setTimestep();
    this.state.phase = PHASES.results;
  }

  // Sends everything about the match again to a page that has just been loaded or reconnected.
  tellAgain(client) {
    if (!this.match) return;
    this.match.forget(client);
    if (this.state.phase === PHASES.results) this.match.share(this.clients);
  }

  // The host takes everybody back to the lobby for another match.
  returnToLobby(client) {
    if (!canPlayAgain(this.state, client.sessionId)) return;
    this.drivers.clear();
    this.street = null;
    this.match = null;
    this.state.phase = PHASES.lobby;
  }

  // Moves a player to where their page says they are, if they can have got there. Otherwise they
  // stay at the last good place, and their page is told to go back to it.
  movePlayer(client, message) {
    const driver = this.drivers.get(client.sessionId);
    const move = readMove(message);
    if (!driver || !move) return;
    const player = this.state.players.get(client.sessionId);
    const now = getNow();
    if (driver.travel.accept(player, move, now)) {
      player.assign(move);
    } else if (now - driver.putBackAt >= MOVES.putBackPause) {
      driver.putBackAt = now;
      client.send('putBack');
    }
  }

  // Tells everybody that a player crashed into a vehicle, as judged by their own page, if that can
  // have happened.
  crashInto(client, message) {
    const driver = this.drivers.get(client.sessionId);
    if (!driver?.canCrash(getNow())) return;
    const crash = readCrash(message, this.street.vehicles.length);
    if (!crash) return;
    const player = unpackMove(this.state.players.get(client.sessionId));
    if (!this.street.crash(crash, player)) return;
    this.match.crash(client.sessionId, crash.impact.hardness);
    this.broadcast('crash', packCrash(crash.index, crash.impact, crash.rickshaw));
  }

  // The same for somebody on foot who was knocked over.
  knockDown(client, message) {
    const driver = this.drivers.get(client.sessionId);
    if (!driver?.canKnockDown(getNow())) return;
    const claim = readKnockdown(message, this.street.crossers.length);
    if (!claim) return;
    const player = unpackMove(this.state.players.get(client.sessionId));
    if (!this.street.knockDown(claim, player)) return;
    this.match.knockDown(client.sessionId);
    this.broadcast('knockdown', message);
  }

  // Lets the others and the street hear a player's horn, but not without end.
  soundHorn(client) {
    const driver = this.drivers.get(client.sessionId);
    const now = getNow();
    if (!driver || now - driver.hornAt < MOVES.hornPause) return;
    driver.hornAt = now;
    const player = this.state.players.get(client.sessionId);
    player.horns = (player.horns + 1) % 256;
    this.street.honk(unpackMove(player));
  }
}
