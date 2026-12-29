// Horns a driver can choose from. Their sounds are in client/audio. The private ones are clips of others,
// so they are not in git and cannot be chosen online.
export const HORNS = [
  { id: 'trumpet', name: 'Trumpet' },
  { id: 'truck', name: 'Truck' },
  { id: 'funny', name: 'Funny' },
  { id: 'meme', name: 'Meme' },
  { id: 'hato', name: 'Hato!', isPrivate: true },
  { id: 'chal', name: 'Chal na!', isPrivate: true }
];

export const DEFAULT_HORN = HORNS[0].id;

// Falls back to the usual horn for anything that is not in the list.
export function cleanHorn(id) {
  return HORNS.some((horn) => horn.id === id) ? id : DEFAULT_HORN;
}
