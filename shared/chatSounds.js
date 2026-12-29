// Short sounds that a player can play for the whole room while driving, in the order of the menu. Their
// recordings are in client/audio/chatSound.js.
export const CHAT_SOUNDS = [
  { id: 'elvish', name: 'Elvish bhai' },
  { id: 'chalti-firti', name: 'Chalti firti…' },
  { id: 'laugh', name: 'Ha ha ha!' },
  { id: 'jis-raah', name: 'Jis raah pe…' },
  { id: 'beta-rok', name: 'Beta, rok re!' },
  { id: 'violin', name: 'Sad violin' },
  { id: 'hare-ram', name: 'Hari Ram Krishna' },
  { id: 'lekin', name: 'Lekin ye…' },
  { id: 'galti', name: 'Ye meri galti hai' },
  { id: 'hello', name: 'Kahan aa gaya?' }
];

// The sound with this id, or undefined for anything that is not in the list.
export function findChatSound(id) {
  return CHAT_SOUNDS.find((sound) => sound.id === id);
}
