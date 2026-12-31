import { ROOM } from './config.js';

// No letters or numbers that look or sound alike, because people read codes out loud.
const CODE_LETTERS = 'ACDEFHJKMNPRTUWXY';
// Counts as a letter or a sign, but shows nothing.
const BLANK_LETTERS = /[\u115f\u1160\u2800\u3164\uffa0]/g;
// A room goes from the lobby to loading, driving and the results, and back to the lobby. Loading
// lasts until everybody has the street, so that nobody loses time of the match.
export const PHASES = {
  lobby: 'lobby',
  loading: 'loading',
  driving: 'driving',
  results: 'results'
};
// Numbers that the server sends when it turns somebody away. Colyseus uses lower ones itself.
export const ROOM_ERRORS = { driving: 4301, noFreeCode: 4302 };

// Tidies a name that somebody typed. Returns an empty string if nothing is left to see.
export function cleanName(text, maxLength = ROOM.maxNameLength) {
  if (typeof text !== 'string') return '';
  const tidy = text
    // Hidden characters could break the list of players. Joiners stay, Marathi needs them.
    .replace(/[^\P{C}\u200c\u200d]/gu, ' ')
    .replace(BLANK_LETTERS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const name = [...tidy].slice(0, maxLength).join('').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(name) ? name : '';
}

// Adds a number to a name that somebody in the room already has, so that both can be told apart.
export function makeNameUnique(name, takenNames) {
  const taken = new Set([...takenNames].map((takenName) => takenName.toLowerCase()));
  let unique = name;
  for (let number = 2; taken.has(unique.toLowerCase()); number++) {
    const ending = ` ${number}`;
    const start = [...name].slice(0, ROOM.maxNameLength - ending.length).join('');
    unique = start.trim() + ending;
  }
  return unique;
}

// Turns what somebody typed or pasted into a code, which may still be incomplete. Out of a whole
// invite link, or a message with one in it, only the code is taken.
export function cleanCode(text) {
  const typed = String(text ?? '');
  const invite = typed.match(/[?&]room=([^&#\s]*)/i);
  if (!invite && typed.includes('://')) return '';
  return (invite ? invite[1] : typed)
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, ROOM.codeLength);
}

// Makes a new room code. `random` returns a number from 0 to 1.
export function createCode(random = Math.random) {
  return Array.from(
    { length: ROOM.codeLength },
    () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)]
  ).join('');
}

// How many players are there right now. `players` is anything that lists { isConnected }.
export function countConnected(players) {
  return [...players].filter(({ isConnected }) => isConnected).length;
}

// How many seconds the seat of somebody who lost the connection is kept. In a match it is theirs until the end, as
// long as somebody else is still driving. A room that everybody has left has to close.
export function getSeatTime(phase, connectedCount) {
  return phase === PHASES.driving && connectedCount > 0 ? Infinity : ROOM.reconnectTime;
}

// Whether nobody has to be waited for. `players` lists { isReady }.
export function isEverybodyReady(players) {
  const seats = [...players];
  return seats.length > 0 && seats.every(({ isReady }) => isReady);
}

// Who should be the host. `players` lists [id, { isConnected }] in the order that they joined.
// The host stays until they leave or drop out, and keeps the room if nobody else is there.
export function chooseHost(players, hostId) {
  const seats = new Map(players);
  if (seats.get(hostId)?.isConnected) return hostId;
  const next = [...seats].find(([, { isConnected }]) => isConnected);
  if (next) return next[0];
  return seats.has(hostId) ? hostId : ([...seats.keys()][0] ?? '');
}

// Whether this player may start the match now. Only players who are connected count.
export function canStart({ hostId, phase, connectedCount }, playerId) {
  return (
    playerId === hostId && phase === PHASES.lobby && connectedCount >= ROOM.minPlayers
  );
}

// Whether this player may choose what is played.
export function canChangeMode({ hostId, phase }, playerId) {
  return playerId === hostId && phase === PHASES.lobby;
}

// Whether this player may take everybody back to the lobby after a match.
export function canPlayAgain({ hostId, phase }, playerId) {
  return playerId === hostId && phase === PHASES.results;
}
