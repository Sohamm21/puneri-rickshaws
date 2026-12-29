// Horns a driver can choose from. Their sounds are in client/audio.
export const HORNS = [
  { id: 'trumpet', name: 'Trumpet' },
  { id: 'chicken', name: 'Chicken' },
  { id: 'funny', name: 'Funny' },
  { id: 'meme', name: 'Meme' },
  { id: 'hato', name: 'Hato!' },
  { id: 'chal', name: 'Chal na!' }
];

export const DEFAULT_HORN = HORNS[0].id;

// Falls back to the usual horn for anything that is not in the list.
export function cleanHorn(id) {
  return HORNS.some((horn) => horn.id === id) ? id : DEFAULT_HORN;
}
