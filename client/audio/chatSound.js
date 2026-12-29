import { createRecordings } from './recordings.js';

// Which part of each recording is played, in seconds, and how much louder, so that all of them sound about
// equally loud. The files are in public/sounds/chat, named after the ids of shared/chatSounds.js.
export const CHAT_RECORDINGS = {
  elvish: { from: 0.05, to: 8.65, volume: 0.45 },
  'chalti-firti': { from: 0.1, to: 10.3, volume: 0.9 },
  laugh: { from: 0.15, to: 2.5, volume: 1.7 },
  'jis-raah': { from: 0, to: 6.6, volume: 1.4 },
  'beta-rok': { from: 0.15, to: 6.1, volume: 1.35 },
  violin: { from: 0, to: 4.4, volume: 1 },
  'hare-ram': { from: 0, to: 3, volume: 2 },
  lekin: { from: 0.25, to: 2.45, volume: 2.1 },
  galti: { from: 0.3, to: 9.85, volume: 1.3 },
  hello: { from: 0.15, to: 10.3, volume: 1.3 }
};

// Plays the sounds of the chat menu, from this player and from the others. A new one cuts off the one before,
// whoever played it, or nobody would understand anything.
export function createChatSound(
  recordings = createRecordings('/sounds/chat', CHAT_RECORDINGS)
) {
  let stopCurrent = () => {};
  // Counts the sounds, so a recording that arrives after a newer one stays silent.
  let latest = 0;

  function stop() {
    latest++;
    stopCurrent();
    stopCurrent = () => {};
  }

  async function play(id) {
    stop();
    const turn = latest;
    try {
      const stopThis = await recordings.play(id);
      if (turn === latest) stopCurrent = stopThis;
      else stopThis();
    } catch (error) {
      console.warn('No chat sound:', error.message);
    }
  }

  return { play, stop };
}
