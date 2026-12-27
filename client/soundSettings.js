import { clamp } from '../shared/math.js';

const STORAGE_KEY = 'puneri-rickshaws-sound';
const DEFAULT_LEVEL = 1;

// Turns anything that was stored into { level, isMuted }, with the level from 0 to 1.
export function cleanSound(saved) {
  const level = Number.isFinite(saved?.level) ? clamp(saved.level, 0, 1) : DEFAULT_LEVEL;
  return { level, isMuted: saved?.isMuted === true };
}

// Whether nothing can be heard, by muting or by sliding all the way down.
export function isSilent({ level, isMuted }) {
  return isMuted || level === 0;
}

// Mutes, or brings the sound back at the level it had.
export function toggleMute(sound) {
  if (!isSilent(sound)) return { ...sound, isMuted: true };
  return { level: sound.level || DEFAULT_LEVEL, isMuted: false };
}

// How much louder or quieter to make every sound. Ears hear steps in loudness unevenly, so the
// square makes the slider feel even.
export function getLoudness(sound) {
  return isSilent(sound) ? 0 : sound.level ** 2;
}

// The volume from the last visit. Private windows can refuse to store anything.
export function loadSound() {
  try {
    return cleanSound(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return cleanSound(null);
  }
}

// Remembers the volume for the next visit.
export function saveSound({ level, isMuted }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ level, isMuted }));
  } catch {
    // Playing works without it.
  }
}
