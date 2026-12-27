// Horns a driver can choose from. Their sounds are in client/audio.
export const HORNS = [
  { id: 'trumpet', name: 'Trumpet', marathi: 'ट्रंपेट' },
  { id: 'truck', name: 'Truck', marathi: 'ट्रक' },
  { id: 'funny', name: 'Funny', marathi: 'मजेदार' },
  { id: 'meme', name: 'Meme', marathi: 'मीम' },
  { id: 'hato', name: 'Hato!', marathi: 'हटा!' },
  { id: 'chal', name: 'Chal na!', marathi: 'चल ना!' }
];

export const DEFAULT_HORN = HORNS[0].id;

// Falls back to the usual horn for anything that is not in the list.
export function cleanHorn(id) {
  return HORNS.some((horn) => horn.id === id) ? id : DEFAULT_HORN;
}
