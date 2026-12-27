import { ROOM } from '../../shared/config.js';
import { cleanTimeOfDay } from '../../shared/timeOfDay.js';

const ROOM_TYPE = 'match';
// Codes Colyseus gives when a room does not exist, or takes nobody any more.
const NO_SUCH_ROOM = 522;

// In development the rooms run next to the page, also when a phone opens it over Wi-Fi.
function getServerAddress() {
  const { protocol, hostname } = window.location;
  return (
    import.meta.env?.VITE_SERVER_URL ?? `${protocol}//${hostname}:${ROOM.serverPort}`
  );
}

// Loaded only when somebody plays with friends, which keeps the first load small.
async function connect() {
  const { ColyseusSDK } = await import('@colyseus/sdk');
  return new ColyseusSDK(getServerAddress());
}

// What went wrong, in words that tell the player what to do.
export function describeError(error, code) {
  if (error?.code === NO_SUCH_ROOM) {
    return /locked|full/i.test(error.message)
      ? `Room ${code} is full or already driving.`
      : `There is no room ${code}. Check the code with your friend.`;
  }
  return 'The room server is not answering. Check your internet and try again.';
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
    players: [...players.entries()].map(([id, { name, horn, isConnected }]) => ({
      id,
      name,
      horn,
      isConnected
    }))
  };
}

// Wraps a joined room. `onChange` gets the room each time it changes, and `onClosed` is called
// if the connection ends without the player leaving.
function wrapRoom(room, { onChange, onClosed }) {
  let hasLeft = false;
  room.onStateChange(() => onChange(describeRoom(room)));
  room.onLeave(() => {
    if (!hasLeft) onClosed();
  });
  return {
    start: () => room.send('start'),
    leave() {
      hasLeft = true;
      room.leave();
    }
  };
}

// Opens a new room with this player as its host. `player` is { name, horn, timeOfDay }.
export async function openRoom(player, handlers) {
  const client = await connect();
  return wrapRoom(await client.create(ROOM_TYPE, player), handlers);
}

// Joins a friend's room by its code.
export async function joinRoom(code, player, handlers) {
  const client = await connect();
  return wrapRoom(await client.joinById(code, player), handlers);
}
