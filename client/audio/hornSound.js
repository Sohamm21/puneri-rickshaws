import { cleanHorn } from '../../shared/horns.js';
import { getAudioContext } from './audioContext.js';
import { RECORDINGS } from './hornRecordings.js';
import { createRecordings } from './recordings.js';

// The horn button: one horn at a time, however often it is pressed.
export function createHornSound() {
  const recordings = createRecordings('/sounds/horns', RECORDINGS);
  let busyUntil = 0;
  let stopCurrent = () => {};
  // Counts the presses, so a recording that arrives after a newer press stays silent.
  let latestPress = 0;

  async function start(hornId) {
    const press = latestPress;
    try {
      const stop = await recordings.play(hornId);
      if (press === latestPress) stopCurrent = stop;
      else stop();
    } catch (error) {
      console.warn('No horn sound:', error.message);
    }
  }

  // `isInterrupting` cuts in on a horn that is still sounding.
  function play(chosen, { isInterrupting = false } = {}) {
    const now = getAudioContext().currentTime;
    if (!isInterrupting && now < busyUntil) return;
    latestPress++;
    stopCurrent();
    const hornId = cleanHorn(chosen);
    const { from, to } = RECORDINGS[hornId];
    busyUntil = now + to - from;
    start(hornId);
  }

  // Fetches a horn ahead of time, so the first press on the road is not late.
  function prepare(chosen) {
    // A failure is reported when the horn is pressed.
    recordings.load(cleanHorn(chosen)).catch(() => {});
  }

  return { play, prepare };
}
