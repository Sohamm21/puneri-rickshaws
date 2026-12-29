// The first line of every plate, which nobody can change.
export const PLATE_CITY = 'MH 12';
// Letters, numbers and spaces that fit on the second line.
export const PLATE_LENGTH = 8;

// Like on the codes of rooms, nothing that looks like something else.
const SERIES_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

// Tidies the second line that somebody typed: capitals, numbers and single spaces, in any script. Returns an
// empty string if nothing is left.
export function cleanPlate(text) {
  if (typeof text !== 'string') return '';
  const tidy = text
    .toUpperCase()
    // Marathi needs its vowel signs and joiners.
    .replace(/[^\p{L}\p{M}\p{N}\u200c\u200d]+/gu, ' ')
    .trim();
  const plate = [...tidy].slice(0, PLATE_LENGTH).join('').trim();
  return /[\p{L}\p{N}]/u.test(plate) ? plate : '';
}

// Makes up a plate such as "KA 4821", for whoever has not chosen one. `random` returns a number from 0 to 1.
export function makePlate(random = Math.random) {
  const pickLetter = () => SERIES_LETTERS[Math.floor(random() * SERIES_LETTERS.length)];
  const number = 1 + Math.floor(random() * 9999);
  return `${pickLetter()}${pickLetter()} ${String(number).padStart(4, '0')}`;
}
