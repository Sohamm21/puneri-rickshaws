import { CloseCode, matchMaker, Room, ServerError } from '@colyseus/core';
import { ROOM, SERIES, STREET_SHARING } from '../shared/config.js';
import { findChatSound } from '../shared/chatSounds.js';
import { cleanHorn } from '../shared/horns.js';
import { cleanLook } from '../shared/looks.js';
import { cleanPlate, makePlate } from '../shared/numberPlates.js';
import { loadMap } from '../shared/maps/index.js';
import { cleanMode, DEFAULT_MODE, hasTeams, isMode } from '../shared/modes.js';
import { packPlace, readMove, unpackMove, unpackPlayer } from '../shared/moves.js';
import {
  canChangeMode,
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
import { countWins, findWinners, startNextSeries } from '../shared/series.js';
import { createClearDistance } from '../shared/street/outlines.js';
import { findStartSlots } from '../shared/street/startSlots.js';
import { createSmokeClouds } from '../shared/smokeClouds.js';
import { packKnockdown, readKnockdown } from '../shared/people/knockdownMessage.js';
import { drawVehicles } from '../shared/teams.js';
import { cleanTimeOfDay } from '../shared/timeOfDay.js';
import { packCrash, readCrash } from '../shared/traffic/crashMessage.js';
import { DEFAULT_VEHICLE } from '../shared/vehicles.js';
import { letBang, letFall, letSmokeIn } from './bikeEvents.js';
import { createDriver } from './driver.js';
import { letSpit, letSpitHit } from './gutka.js';
import { letPlayersCrash } from './playerCrashes.js';
import { letShove } from './lyingBikes.js';
import { createRoomMatch } from './roomMatch.js';
import { releaseCode, reserveCode } from './roomCodes.js';
import { LookState, PlayerState, RoomState } from './roomState.js';
import { createRoomStreet } from './roomStreet.js';
import { createSeats } from './seats.js';
import { letBeamsBlind, letFlash } from './upperBeam.js';

const DEFAULT_NAME = 'Rickshawala';
// Built once, before anybody plays, because it takes a second or two.
const map = loadMap();
const startSlots = findStartSlots(map, ROOM.maxPlayers);
const getClearDistance = createClearDistance(map.buildings);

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
  // What only the server knows about each driver, by their id, as from driver.js.
  drivers = new Map();
  // The plates that the players have chosen, by their id, because the champion drives with another one.
  plates = new Map();
  // Who may come back after losing the connection.
  seats = createSeats(this, { onGone: (id) => this.removePlayer(id) });
  // The traffic and the people on the road, from the start of the match.
  street = null;
  // The black smoke of the bikes. Only with teams.
  smoke = null;
  // The passengers and the money, until everybody goes back to the lobby.
  match = null;
  // Ends the wait for somebody who loads for too long. Only set while the room is loading.
  loadLimit = null;
  // Whether the loading screen has shown the teams for long enough.
  areTeamsRead = true;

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
    this.state.mode = DEFAULT_MODE;
    await this.setPrivate(true);
    this.onMessage('mode', (client, mode) => this.changeMode(client, mode));
    this.onMessage('start', (client) => this.startMatch(client));
    this.onMessage('ready', (client, mode) => this.setReady(client, mode));
    this.onMessage('move', (client, message) => this.movePlayer(client, message));
    this.onMessage('horn', (client) => this.soundHorn(client));
    this.onMessage('chatSound', (client, id) => this.playChatSound(client, id));
    this.onMessage('bang', (client) => letBang(this.getParts(client), getNow()));
    this.onMessage('spit', (client) => letSpit(this.getParts(client), getNow()));
    this.onMessage('spitHit', (client, id) => this.spitAt(client, id));
    this.onMessage('flash', (client) => letFlash(this.getParts(client), getNow()));
    this.onMessage('fall', (client, side) =>
      letFall(this.getParts(client), side, getNow())
    );
    this.onMessage('crash', (client, message) => this.crashInto(client, message));
    this.onMessage('playerCrash', (client, message) =>
      this.crashWithPlayer(client, message)
    );
    this.onMessage('shove', (client, message) => this.shoveBike(client, message));
    this.onMessage('knockdown', (client, message) => this.knockDown(client, message));
    this.onMessage('quote', (client, option) =>
      this.match?.quote(client.sessionId, option)
    );
    this.onMessage('pothole', (client, index) =>
      this.match?.hitPothole(client.sessionId, index)
    );
    this.onMessage('runOver', (client, passenger) =>
      this.match?.runOver(client.sessionId, passenger)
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
    player.plate = cleanPlate(options?.plate) || makePlate();
    this.plates.set(client.sessionId, player.plate);
    // Pages from before there were looks send none, and get the usual one.
    player.look = new LookState().assign(cleanLook(options?.look));
    player.horn = cleanHorn(options?.horn);
    player.isConnected = true;
    player.isOnStreet = true;
    player.isReady = false;
    player.vehicle = DEFAULT_VEHICLE;
    player.horns = 0;
    player.bangs = 0;
    player.falls = 0;
    player.smokes = 0;
    player.spits = 0;
    player.flashes = 0;
    player.wins = 0;
    player.isChampion = false;
    players.set(client.sessionId, player);
    this.seats.add(client);
    this.updateHost();
  }

  // Phones lose their connection easily, so the seat is kept, as getSeatTime says. It still counts for a
  // full room, but not for the players needed to start.
  onDrop(client) {
    if (!this.setConnected(client, false)) return;
    const player = this.state.players.get(client.sessionId);
    // Everybody sees them stand where they were last.
    player.speed = 0;
    // They may have reloaded the page, and then the street has to load again.
    player.isReady = false;
    this.seats.keep(client);
    this.updateSeats();
    this.goOnWithout(client.sessionId);
  }

  onReconnect(client) {
    this.seats.takeBack(client);
    this.setConnected(client, true);
    this.state.players.get(client.sessionId).isOnStreet = true;
    this.updateSeats();
  }

  // Lets the others go on if a player who has just dropped out does not come back soon.
  goOnWithout(id) {
    const player = this.state.players.get(id);
    const wait = this.seats.getWait(id);
    // They may have come back and dropped out again since then.
    const isStillAway = () => wait !== null && this.seats.getWait(id) === wait;
    this.clock.setTimeout(() => {
      if (isStillAway()) player.isOnStreet = false;
    }, ROOM.awayTime * 1000);
    this.clock.setTimeout(() => {
      if (!isStillAway() || this.state.phase !== PHASES.loading) return;
      player.isReady = true;
      this.driveWhenReady();
    }, ROOM.awayLoadTime * 1000);
  }

  // Colyseus calls this for somebody who leaves, and also if the line broke while they were coming back.
  async onLeave(client, code) {
    if (code !== CloseCode.FAILED_TO_RECONNECT) {
      this.removePlayer(client.sessionId);
      return;
    }
    // Colyseus still has to finish the last time that it kept the seat.
    await new Promise((resolve) => setImmediate(resolve));
    this.onDrop(client);
  }

  // The room goes on without somebody who leaves, or who did not come back in time.
  removePlayer(id) {
    if (!this.state.players.delete(id)) return;
    this.seats.remove(id);
    this.drivers.delete(id);
    this.plates.delete(id);
    // They stay in the result of a match that is over.
    if (this.state.phase === PHASES.driving) this.match.leave(id);
    this.updateHost();
    this.updateSeats();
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

  // Changes how long seats are kept, after the phase or who is there has changed.
  updateSeats() {
    const { phase, players } = this.state;
    this.seats.updateLimits(phase, countConnected(players.values()));
  }

  // Makes somebody else the host if the host is gone.
  updateHost() {
    this.state.hostId = chooseHost(this.state.players.entries(), this.state.hostId);
  }

  // The host chooses what is played. The other mode needs other vehicles, so every page has to say again
  // that it is ready.
  changeMode(client, mode) {
    const { state } = this;
    if (!canChangeMode(state, client.sessionId)) return;
    if (!isMode(mode) || mode === state.mode) return;
    state.mode = mode;
    for (const player of state.players.values()) player.isReady = false;
  }

  // Notes that somebody's page has loaded all that `mode` needs, which can be long before the match.
  setReady(client, mode) {
    const player = this.state.players.get(client.sessionId);
    if (!player || cleanMode(mode) !== this.state.mode) return;
    player.isReady = true;
    this.driveWhenReady();
  }

  // Gets the match going when the host says so. It waits for everybody to load the street, but not
  // for ever.
  startMatch(client) {
    const { hostId, phase, players } = this.state;
    const connectedCount = countConnected(players.values());
    if (!canStart({ hostId, phase, connectedCount }, client.sessionId)) return;
    // Drawn now and not later, so that the loading screen can show the teams.
    const vehicles = drawVehicles(this.state.mode, players, Math.random);
    for (const [id, player] of players) {
      player.vehicle = vehicles.get(id);
      // Nobody waits for a player who was away already.
      if (!player.isConnected) player.isReady = true;
    }
    this.state.phase = PHASES.loading;
    this.loadLimit = this.clock.setTimeout(
      () => this.startDriving(),
      ROOM.loadTime * 1000
    );
    this.areTeamsRead = !hasTeams(this.state.mode);
    if (!this.areTeamsRead) {
      this.clock.setTimeout(() => {
        this.areTeamsRead = true;
        this.driveWhenReady();
      }, ROOM.teamsTime * 1000);
    }
    this.driveWhenReady();
  }

  // Ends the loading as soon as nobody has to be waited for.
  driveWhenReady() {
    const { phase, players } = this.state;
    if (phase !== PHASES.loading || !this.areTeamsRead) return;
    if (isEverybodyReady(players.values())) this.startDriving();
  }

  // Sends everybody onto the road, each to a place of their own.
  startDriving() {
    this.loadLimit.clear();
    this.loadLimit = null;
    [...this.state.players].forEach(([id, player], i) => {
      player.assign(packPlace(startSlots[i]));
      this.drivers.set(id, createDriver(map, player.vehicle, getNow()));
    });
    this.state.phase = PHASES.driving;
    this.updateSeats();
    this.runMatch();
  }

  // Runs the street and the match until it is over. Everybody gets all of the street each
  // time, so whoever comes back needs nothing else.
  runMatch() {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const { players, mode } = this.state;
    const drivers = [...players].map(([id, { name, vehicle }]) => ({
      id,
      name,
      vehicle
    }));
    this.street = createRoomStreet(map, {
      seed,
      startSlots,
      timeOfDay: this.state.timeOfDay
    });
    this.match = createRoomMatch(map, {
      seed,
      players: drivers,
      hasTeams: hasTeams(mode)
    });
    this.smoke = hasTeams(mode) ? createSmokeClouds() : null;
    let lastTime = getNow();
    this.setTimestep(() => {
      const now = getNow();
      const rickshaws = [...players.values()]
        .filter(({ isOnStreet }) => isOnStreet)
        .map(unpackPlayer);
      this.street.advance(now - lastTime, { rickshaws });
      if (this.smoke) letSmokeIn({ smoke: this.smoke, players, match: this.match }, now);
      this.blindRivals(now);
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
    // Without any step the clock of the room would stand still, and the next match would never begin.
    this.setTimestep(() => {});
    this.countMatch();
    this.state.phase = PHASES.results;
    this.updateSeats();
  }

  // Notes who has won the match, and gives the plate of the champion to whoever has the title now.
  countMatch() {
    const { players } = this.state;
    countWins(players, findWinners(this.match.getView(null)));
    for (const [id, player] of players)
      player.plate = player.isChampion ? SERIES.plate : this.plates.get(id);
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
    startNextSeries(this.state.players);
    this.state.phase = PHASES.lobby;
  }

  // Moves a player to where their page says they are, if they can have got there. Otherwise they
  // stay at the last good place, and their page is told to go back to it.
  movePlayer(client, message) {
    const driver = this.drivers.get(client.sessionId);
    const move = driver && readMove(message, driver.vehicle);
    if (!move) return;
    const player = this.state.players.get(client.sessionId);
    const now = getNow();
    if (driver.travel.accept(player, move, now)) {
      player.assign(move);
    } else if (driver.canPutBack(now)) {
      client.send('putBack');
    }
  }

  // Tells everybody that a player crashed into a vehicle, as judged by their own page, if that can
  // have happened.
  crashInto(client, message) {
    const driver = this.drivers.get(client.sessionId);
    if (!driver?.canCrash(getNow())) return;
    const crash = readCrash(message, this.street.vehicles.length, driver.vehicle);
    if (!crash) return;
    const player = unpackPlayer(this.state.players.get(client.sessionId));
    if (!this.street.crash(crash, player)) return;
    this.match.crash(client.sessionId, crash.impact.hardness);
    this.broadcast('crash', packCrash(crash.index, crash.impact, crash.rickshaw));
  }

  // Passes on what the page of one player says that they did to the one in `message.with`. `judge` checks it, as
  // letPlayersCrash and letShove do, and returns the numbers for the other one or null.
  tellOther(client, message, type, judge) {
    const other = this.clients.find(({ sessionId }) => sessionId === message?.with);
    if (!other || other === client) return;
    const pair = [client, other].map((one) => this.getParts(one));
    const numbers = judge(...pair, message.numbers, getNow());
    if (numbers) other.send(type, { from: client.sessionId, numbers });
  }

  // Tells a player that somebody else has crashed with them.
  crashWithPlayer(client, message) {
    this.tellOther(client, message, 'playerCrash', letPlayersCrash);
  }

  // The gutka of a player landed on the one with this `id`, as their own page saw it.
  spitAt(client, id) {
    const other = this.clients.find(({ sessionId }) => sessionId === id);
    if (!other || other === client || !hasTeams(this.state.mode)) return;
    letSpitHit(this.getParts(client), this.getParts(other), getNow());
  }

  // Lets every upper beam that is on now blind the rivals in it.
  blindRivals(now) {
    const { drivers, match, state } = this;
    const { players, mode } = state;
    letBeamsBlind(
      { players, drivers, match, hasTeams: hasTeams(mode), getClearDistance },
      now
    );
  }

  // Tells a player whose bike lies on the road that somebody drove into it.
  shoveBike(client, message) {
    this.tellOther(client, message, 'shove', letShove);
  }

  // The same for somebody on foot who was knocked over.
  knockDown(client, message) {
    const driver = this.drivers.get(client.sessionId);
    if (!driver?.canKnockDown(getNow())) return;
    const claim = readKnockdown(message, this.street.crossers.length, driver.vehicle);
    if (!claim) return;
    const player = unpackPlayer(this.state.players.get(client.sessionId));
    if (!this.street.knockDown(claim, player)) return;
    this.match.knockDown(client.sessionId);
    // Not the message itself, because what was too much in it has been cut down.
    const { id, place, pose, rickshaw } = claim;
    this.broadcast(
      'knockdown',
      packKnockdown({ id, ...place, fall: { pose } }, rickshaw)
    );
  }

  // All that belongs to a player on the road, for bikeEvents.js. Without a match some of it is missing.
  getParts({ sessionId: id }) {
    const { street, match, smoke } = this;
    const player = this.state.players.get(id);
    return { id, driver: this.drivers.get(id), player, street, match, smoke };
  }

  // Lets the others and the street hear a player's horn, but not without end.
  soundHorn(client) {
    const { driver, player, street, match } = this.getParts(client);
    if (!driver?.canHonk(getNow())) return;
    player.horns = (player.horns + 1) % 256;
    street.honk(unpackPlayer(player));
    match.honk(client.sessionId);
  }

  // Plays a sound of the chat menu for everybody else in the room, and says who it is from.
  playChatSound(client, id) {
    const driver = this.drivers.get(client.sessionId);
    if (!driver || !findChatSound(id) || !driver.canChat(getNow())) return;
    this.broadcast('chatSound', { from: client.sessionId, id }, { except: client });
  }
}
