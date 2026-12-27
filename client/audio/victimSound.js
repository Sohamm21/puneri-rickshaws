import { getAudioContext } from './audioContext.js';
import { createRecordings } from './recordings.js';

// What people shout when gutka lands on them. The files are not in git, because their
// licences are unknown. Without them they stay silent.
const SHOUTS = {
  oye: { from: 0.85, to: 2.9, volume: 0.7 },
  murkh: { from: 0, to: 3.5, volume: 1.2 }
};

export function createVictimSound() {
  const recordings = createRecordings('/sounds/voices', SHOUTS);
  let busyUntil = 0;

  // Shouts as the one who was hit, unless somebody is still shouting.
  function play({ isWoman }) {
    const now = getAudioContext().currentTime;
    if (now < busyUntil) return;
    const shout = isWoman ? 'murkh' : 'oye';
    busyUntil = now + SHOUTS[shout].to - SHOUTS[shout].from;
    recordings.play(shout).catch((error) => console.warn('No shouting:', error.message));
  }

  // Fetches the shouts ahead of time, so they are not late. A failure is reported by `play`.
  function prepare() {
    for (const shout of Object.keys(SHOUTS)) recordings.load(shout).catch(() => {});
  }

  return { play, prepare };
}
