import { ROOM } from '../../shared/config.js';
import { cleanLook } from '../../shared/looks.js';
import { cleanMode } from '../../shared/modes.js';
import { unpackMove } from '../../shared/moves.js';
import { PHASES } from '../../shared/room.js';
import { cleanTimeOfDay } from '../../shared/timeOfDay.js';
import { cleanVehicle } from '../../shared/vehicles.js';
import { createLineDelay } from './lineDelay.js';
import { createMoveSender } from './moveSender.js';
import { limitTime, untilAborted, waitForServer } from './serverWait.js';

const ROOM_TYPE = 'match';

// In development the rooms run next to the page, also when a phone opens it over Wi-Fi.
function getServerAddress() {
  const { protocol, hostname } = window.location;
  return (
    import.meta.env?.VITE_SERVER_URL ?? `${protocol}//${hostname}:${ROOM.serverPort}`
  );
}

// The looks that were read already, by what the server sent. Everybody keeps theirs, and positions come too often to
// clean them each time.
const cleanLooks = new WeakMap();

// The look of a player in the room, as in shared/looks.js. An older server sends none.
function readLook({ look }) {
  if (!look) return cleanLook(null);
  if (!cleanLooks.has(look)) cleanLooks.set(look, cleanLook(look));
  return cleanLooks.get(look);
}

// Plain copy of the room for the screens, so they do not depend on Colyseus.
function describeRoom(room) {
  const { phase, hostId, timeOfDay, mode, players } = room.state;
  return {
    code: room.roomId,
    phase,
    hostId,
    timeOfDay: cleanTimeOfDay(timeOfDay),
    mode: cleanMode(mode),
    myId: room.sessionId,
    isReconnecting: room.reconnection.isReconnecting,
    players: [...players.entries()].map(([id, player]) => {
      const { name, horn, vehicle, isConnected, isReady } = player;
      return {
        id,
        name,
        horn,
        vehicle: cleanVehicle(vehicle),
        look: readLook(player),
        isConnected,
        isReady
      };
    })
  };
}

// Where this player was last according to the server, as { x, z, yaw }, or null in the lobby.
function getOwnPlace({ state, sessionId }) {
  const player = state.players.get(sessionId);
  if (state.phase !== PHASES.driving || !player) return null;
  const { x, z, yaw } = unpackMove(player);
  return { x, z, yaw };
}

// The other players on the road, with where they are as whole numbers of shared/moves.js.
function listRivals({ state, sessionId }) {
  if (state.phase !== PHASES.driving) return [];
  return [...state.players.entries()]
    .filter(([id]) => id !== sessionId)
    .map(([id, player]) => {
      const { name, plate, horn, horns, bangs, falls, fallSide, smokes, spits } = player;
      const { time, x, z, yaw, speed, steer, tilt } = player;
      return {
        id,
        name,
        plate,
        look: readLook(player),
        vehicle: cleanVehicle(player.vehicle),
        horn,
        horns,
        bangs,
        falls,
        fallSide,
        smokes,
        spits,
        move: { time, x, z, yaw, speed, steer, tilt }
      };
    });
}

// Keeps trying to come back for as long as the server may keep the seat. The server ends it sooner
// by turning a late player away.
function setUpReconnection({ reconnection }) {
  reconnection.minUptime = 0;
  reconnection.maxDelay = ROOM.reconnectPause * 1000;
  reconnection.maxRetries = Math.ceil(ROOM.lobbyReconnectTime / ROOM.reconnectPause);
}

// Wraps a joined room. `onChange` gets the room each time that something other than a position
// changes, and the player's own place. `onRivals` gets the others each time one of them moves, and
// `onPutBack` the last good place if the server did not believe a move. `onStreet` gets the
// bytes of the traffic and the people and how many seconds they were on their way, `onCrash` the
// numbers of shared/traffic/crashMessage.js, `onPlayerCrash` the { from, numbers } of a crash that another player had
// with this one, as in shared/playerCrash.js, `onShove` the same if somebody drove into the player's lying bike, as in
// shared/lyingBike.js, and `onKnockdown` those of
// shared/people/knockdownMessage.js. `onMatch` gets what is new in the view of shared/match/match.js,
// and `onMatchEvent` each of its events. `onChatSound` gets the { from, id } of a sound that another player plays:
// theirs and that of shared/chatSounds.js. `onClosed` is called if the connection ends for good
// without the player leaving.
function wrapRoom(
  room,
  {
    onChange,
    onRivals,
    onPutBack,
    onStreet,
    onCrash,
    onPlayerCrash,
    onShove,
    onKnockdown,
    onMatch,
    onMatchEvent,
    onChatSound,
    onClosed
  }
) {
  let hasLeft = false;
  // The mode that this page has loaded everything for.
  let readyFor = null;
  let shown = null;
  const showChange = () => {
    if (hasLeft || !room.state?.players) return;
    const description = describeRoom(room);
    const text = JSON.stringify(description);
    // Positions change many times a second, which is nothing for the menus.
    if (text !== shown) {
      shown = text;
      onChange(description, getOwnPlace(room));
    }
    onRivals?.(listRivals(room));
  };
  // Colyseus would keep some of what is sent while the line is down, and send it much too late.
  const isOpen = () => !hasLeft && !room.reconnection.isReconnecting;
  const sendMove = createMoveSender((message) => room.send('move', message));
  const lineDelay = createLineDelay((callback) => room.ping(callback));
  setUpReconnection(room);
  room.onStateChange(showChange);
  // Colyseus only notes that it is reconnecting after telling us about the drop.
  room.onDrop(() => queueMicrotask(showChange));
  room.onReconnect(() => {
    showChange();
    // Colyseus still has to tell the server that this page is back.
    queueMicrotask(() => {
      room.send('sync');
      if (readyFor !== null) room.send('ready', readyFor);
    });
  });
  room.onMessage('putBack', () => {
    if (!hasLeft) onPutBack?.(getOwnPlace(room));
  });
  room.onMessage('street', (bytes) => {
    if (hasLeft) return;
    lineDelay.measure(performance.now() / 1000);
    onStreet?.(bytes, lineDelay.read());
  });
  room.onMessage('crash', (numbers) => {
    if (!hasLeft) onCrash?.(numbers);
  });
  room.onMessage('playerCrash', (crash) => {
    if (!hasLeft) onPlayerCrash?.(crash);
  });
  room.onMessage('shove', (shove) => {
    if (!hasLeft) onShove?.(shove);
  });
  room.onMessage('knockdown', (numbers) => {
    if (!hasLeft) onKnockdown?.(numbers);
  });
  room.onMessage('match', (news) => {
    if (!hasLeft) onMatch?.(news);
  });
  room.onMessage('matchEvent', (event) => {
    if (!hasLeft) onMatchEvent?.(event);
  });
  room.onMessage('chatSound', (played) => {
    if (!hasLeft) onChatSound?.(played);
  });
  room.onLeave(() => {
    if (!hasLeft) onClosed();
  });
  // What was sent before this page could listen, as after a reload, comes again.
  room.send('sync');
  return {
    start: () => room.send('start'),
    // Says that this page has loaded all that `mode` needs, unless the server knows it already. It forgets
    // that when the mode changes.
    setReady(mode) {
      readyFor = mode;
      if (isOpen() && !room.state?.players?.get(room.sessionId)?.isReady)
        room.send('ready', mode);
    },
    // Chooses what is played, if this player is the host. `mode` is one of shared/modes.js.
    setMode(mode) {
      if (isOpen()) room.send('mode', mode);
    },
    // Takes everybody back to the lobby after a match, if this player is the host.
    playAgain: () => room.send('again'),
    // Asks the passenger for the quote numbered `option`.
    quote(option) {
      if (isOpen()) room.send('quote', option);
    },
    // Says that a wheel hit the pothole numbered `index` hard.
    hitPothole(index) {
      if (isOpen()) room.send('pothole', index);
    },
    // Says that this player ran over the passenger with this number at the kerb.
    runOver(passenger) {
      if (isOpen()) room.send('runOver', passenger);
    },
    // Milliseconds that a message needs to the server and back, or null if that is not known.
    getPing: () => (isOpen() ? lineDelay.readLatest() : null),
    // Call every frame with the driving state and the time in seconds.
    move(state, now) {
      if (isOpen()) sendMove(state, now);
    },
    honk() {
      if (isOpen()) room.send('horn');
    },
    // Plays a sound of shared/chatSounds.js for the others.
    playChatSound(id) {
      if (isOpen()) room.send('chatSound', id);
    },
    // Lets the others hear the silencer of this player's bike.
    bang() {
      if (isOpen()) room.send('bang');
    },
    // Lets the others see that this player spits.
    spit() {
      if (isOpen()) room.send('spit');
    },
    // Says that the gutka landed on the player with this `id`.
    spitAt(id) {
      if (isOpen()) room.send('spitHit', id);
    },
    // Says that this player's bike fell to a `side`, 1 for right and -1 for left.
    fall(side) {
      if (isOpen()) room.send('fall', side);
    },
    // Tells the others about an accident with the traffic, as packed by crashMessage.js.
    crash(numbers) {
      if (isOpen()) room.send('crash', numbers);
    },
    // Tells the player with this `id` that the two crashed, as packed by shared/playerCrash.js.
    crashWithPlayer(id, numbers) {
      if (isOpen()) room.send('playerCrash', { with: id, numbers });
    },
    // Tells the player with this `id` that their lying bike was shoved, as packed by shared/lyingBike.js.
    shoveBike(id, numbers) {
      if (isOpen()) room.send('shove', { with: id, numbers });
    },
    // The same for somebody who was knocked over, as packed by knockdownMessage.js.
    knockDown(numbers) {
      if (isOpen()) room.send('knockdown', numbers);
    },
    // The room as `onChange` gets it.
    describe: () => describeRoom(room),
    // What a reloaded page needs to get the same seat back.
    getSeat: () => ({ code: room.roomId, token: room.reconnectionToken }),
    leave() {
      hasLeft = true;
      room.leave();
    }
  };
}

// Gets into a room with `enter`, once the server is awake. `signal` stops the waiting, and a room
// that still opens after that is left again at once.
async function enterRoom(enter, { signal, onSlow, ...handlers }) {
  const address = getServerAddress();
  await waitForServer(address, { signal, onSlow });
  // Loaded only when somebody plays with friends, which keeps the first load small.
  const { ColyseusSDK } = await untilAborted(import('@colyseus/sdk'), signal);
  signal.throwIfAborted();
  const entering = enter(new ColyseusSDK(address));
  try {
    return wrapRoom(
      await untilAborted(entering, limitTime(signal, ROOM.enterTime)),
      handlers
    );
  } catch (error) {
    entering.then((room) => room.leave()).catch(() => {});
    throw error;
  }
}

// Opens a new room with this player as its host. `player` is { name, plate, horn, look, timeOfDay }.
export function openRoom(player, options) {
  return enterRoom((client) => client.create(ROOM_TYPE, player), options);
}

// Joins a friend's room by its code.
export function joinRoom(code, player, options) {
  return enterRoom((client) => client.joinById(code, player), options);
}

// Takes the same seat again after the page was reloaded.
export function returnToRoom({ token }, options) {
  return enterRoom((client) => client.reconnect(token), options);
}
