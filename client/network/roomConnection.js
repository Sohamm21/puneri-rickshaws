import { ROOM } from '../../shared/config.js';
import { cleanTimeOfDay } from '../../shared/timeOfDay.js';
import { limitTime, untilAborted, waitForServer } from './serverWait.js';

const ROOM_TYPE = 'match';

// In development the rooms run next to the page, also when a phone opens it over Wi-Fi.
function getServerAddress() {
  const { protocol, hostname } = window.location;
  return (
    import.meta.env?.VITE_SERVER_URL ?? `${protocol}//${hostname}:${ROOM.serverPort}`
  );
}

// Plain copy of the room for the screens, so they do not depend on Colyseus.
function describeRoom(room) {
  const { phase, hostId, timeOfDay, players } = room.state;
  return {
    code: room.roomId,
    phase,
    hostId,
    timeOfDay: cleanTimeOfDay(timeOfDay),
    myId: room.sessionId,
    isReconnecting: room.reconnection.isReconnecting,
    players: [...players.entries()].map(([id, { name, horn, isConnected }]) => ({
      id,
      name,
      horn,
      isConnected
    }))
  };
}

// Keeps trying to come back for as long as the server may keep the seat. The server ends it sooner
// by turning a late player away.
function setUpReconnection({ reconnection }) {
  reconnection.minUptime = 0;
  reconnection.maxDelay = ROOM.reconnectPause * 1000;
  reconnection.maxRetries = Math.ceil(ROOM.lobbyReconnectTime / ROOM.reconnectPause);
}

// Wraps a joined room. `onChange` gets the room each time it changes, and `onClosed` is called
// if the connection ends for good without the player leaving.
function wrapRoom(room, { onChange, onClosed }) {
  let hasLeft = false;
  const showChange = () => {
    if (!hasLeft && room.state?.players) onChange(describeRoom(room));
  };
  setUpReconnection(room);
  room.onStateChange(showChange);
  // Colyseus only notes that it is reconnecting after telling us about the drop.
  room.onDrop(() => queueMicrotask(showChange));
  room.onReconnect(showChange);
  room.onLeave(() => {
    if (!hasLeft) onClosed();
  });
  return {
    start: () => room.send('start'),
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

// Opens a new room with this player as its host. `player` is { name, horn, timeOfDay }.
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
