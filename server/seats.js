import { getSeatTime } from '../shared/room.js';

// Keeps the seats of a `room` for players who lost the connection, for as long as getSeatTime allows. `onGone` gets the
// id of whoever did not come back in time.
export function createSeats(room, { onGone }) {
  // By the id of the player: the token that gets the seat back, whether they have used it before, and while they are
  // away `wait` as { reconnection, limit }.
  const seats = new Map();

  // Notes the seat of somebody who has just come in.
  function add(client) {
    const { sessionId, reconnectionToken } = client;
    seats.set(sessionId, { token: reconnectionToken, hasReturned: false, wait: null });
  }

  // Keeps the seat of somebody whose connection dropped.
  function keep(client) {
    const id = client.sessionId;
    const seat = seats.get(id);
    if (!seat) return;
    // Colyseus refuses to keep a seat for somebody whose page has not answered yet that it is in. When the line breaks
    // again just after they came back that would throw them out, although they have been in the room all the time.
    if (seat.hasReturned) client._enqueuedMessages = undefined;
    // The time is counted here, because it changes with what happens in the room.
    const reconnection = room.allowReconnection(client, 'manual');
    seat.wait = { reconnection, limit: null };
    reconnection.catch(() => onGone(id));
  }

  // Notes that somebody is back in their seat.
  function takeBack(client) {
    const seat = seats.get(client.sessionId);
    seat.wait?.limit?.clear();
    Object.assign(seat, { wait: null, hasReturned: true });
    // Colyseus makes a new token each time. If the line broke before the page got it, nobody could come back with the old one.
    client.reconnectionToken = seat.token;
  }

  // What stays the same for as long as somebody is away, or null if they are there.
  const getWait = (id) => seats.get(id)?.wait ?? null;

  function remove(id) {
    seats.get(id)?.wait?.limit?.clear();
    seats.delete(id);
  }

  // Call whenever the phase of the room or who is there has changed.
  function updateLimits(phase, connectedCount) {
    const time = getSeatTime(phase, connectedCount);
    for (const { wait } of seats.values()) {
      if (!wait) continue;
      if (time === Infinity) {
        wait.limit?.clear();
        wait.limit = null;
      } else {
        // Whoever had a limit before keeps what is left of it.
        wait.limit ??= room.clock.setTimeout(
          () => wait.reconnection.reject(new Error('away too long')),
          time * 1000
        );
      }
    }
  }

  return { add, keep, takeBack, remove, getWait, updateLimits };
}
