// Horns a driver can choose from. Their sounds are in client/audio/hornSound.js.
export const HORNS = [
  { id: 'bhopu', name: 'Bhopu', marathi: 'भोपू' },
  { id: 'beep', name: 'Beep', marathi: 'बीप' },
  { id: 'peepee', name: 'Pee Pee', marathi: 'पी पी' },
  { id: 'musical', name: 'Musical', marathi: 'संगीत' },
  { id: 'truck', name: 'Truck', marathi: 'ट्रक' }
];

export const DEFAULT_HORN = HORNS[0].id;

// Falls back to the usual horn for anything that is not in the list.
export function cleanHorn(id) {
  return HORNS.some((horn) => horn.id === id) ? id : DEFAULT_HORN;
}
