import { ROOM_ERRORS } from '../../shared/room.js';

// The number Colyseus gives when a room does not exist or is full.
const NO_SUCH_ROOM = 522;
// The number it gives when a seat is no longer kept.
const SEAT_GONE = 524;

// What went wrong while opening or joining a room, in words that tell the player what to do.
export function describeError(error, code) {
  const { code: reason, message } = error ?? {};
  if (reason === ROOM_ERRORS.driving) {
    return `Room ${code} is already driving. Join their next match, or create a room.`;
  }
  if (reason === ROOM_ERRORS.noFreeCode) {
    return 'All rooms are taken right now. Try again in a minute.';
  }
  if (/locked|full/i.test(message)) {
    return `Room ${code} is full. Ask a friend to make space, or create another room.`;
  }
  if (reason === NO_SUCH_ROOM) {
    return `There is no room ${code}. Check the code, or ask your friend if it is still open.`;
  }
  return 'The room server is not answering. Check your internet and try again.';
}

// Whether a seat is gone for good. Otherwise only the line was bad, and it is worth another try.
export function isSeatGone(error) {
  return [NO_SUCH_ROOM, SEAT_GONE].includes(error?.code);
}

// Why a player did not get their seat back after reloading the page.
export function describeReturnError(error, code) {
  if (error?.code === NO_SUCH_ROOM) {
    return `Room ${code} has closed. Create a new one and send the code to your friends.`;
  }
  if (error?.code === SEAT_GONE) {
    return `You were away too long to keep your seat in room ${code}. Try to join it again.`;
  }
  return describeError(error, code);
}

// What to do after the connection to a room ended for good. In a match a seat is kept until the end, so whoever loses it
// there has lost the whole room.
export function describeLostRoom({ code, isDriving }) {
  return isDriving
    ? `Room ${code} has closed because of a network problem. Create a new room.`
    : `You lost the connection to room ${code}. Press Join room to go back in.`;
}
