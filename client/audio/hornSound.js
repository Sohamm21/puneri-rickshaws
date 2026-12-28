import { cleanHorn } from '../../shared/horns.js';
import { getAudioContext } from './audioContext.js';
import { RECORDINGS } from './hornRecordings.js';
import { createRecordings } from './recordings.js';

// The recordings of all horns. Several drivers can share them, so each is fetched only once.
export function createHornRecordings() {
  return createRecordings('/sounds/horns', RECORDINGS);
}

// The horn button: one horn at a time, however often it is pressed.
export function createHornSound(recordings = createHornRecordings()) {
  let busyUntil = 0;
  let stopCurrent = () => {};
  // Counts the presses, so a recording that arrives after a newer press stays silent.
  let latestPress = 0;

  async function start(hornId, share) {
    const press = latestPress;
    try {
      const stop = await recordings.play(hornId, share);
      if (press === latestPress) stopCurrent = stop;
      else stop();
    } catch (error) {
      console.warn('No horn sound:', error.message);
    }
  }

  // `isInterrupting` cuts in on a horn that is still sounding. `share` is how loud it is, from 0
  // to 1.
  function play(chosen, { isInterrupting = false, share = 1 } = {}) {
    const now = getAudioContext().currentTime;
    if (!isInterrupting && now < busyUntil) return;
    latestPress++;
    stopCurrent();
    const hornId = cleanHorn(chosen);
    const { from, to } = RECORDINGS[hornId];
    busyUntil = now + to - from;
    start(hornId, share);
  }

  // Fetches a horn ahead of time, so the first press on the road is not late.
  function prepare(chosen) {
    // A failure is reported when the horn is pressed.
    recordings.load(cleanHorn(chosen)).catch(() => {});
  }

  return { play, prepare };
}
