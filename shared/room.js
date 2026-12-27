import { ROOM } from './config.js';

// No letters or numbers that look or sound alike, because people read codes out loud.
const CODE_LETTERS = 'ACDEFHJKMNPRTUWXY';
export const PHASES = { lobby: 'lobby', driving: 'driving' };

// Tidies a name that somebody typed. Returns an empty string if nothing is left.
export function cleanName(text) {
  const tidy = String(text ?? '')
    // Hidden characters could break the list of players. Joiners stay, Marathi needs them.
    .replace(/[^\P{C}\u200c\u200d]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...tidy].slice(0, ROOM.maxNameLength).join('').trim();
}

// Turns what somebody typed or pasted into a code, which may still be incomplete.
export function cleanCode(text) {
  return String(text ?? '')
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

// Whether this player may start the match now.
export function canStart({ hostId, phase, playerCount }, playerId) {
  return playerId === hostId && phase === PHASES.lobby && playerCount >= ROOM.minPlayers;
}
