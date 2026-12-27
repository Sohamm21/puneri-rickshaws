import { TRAFFIC } from '../config.js';

const { green, amber, red } = TRAFFIC.signal;
const CYCLE = green + amber + red;
// Signals further up the road change later, so they are not all red together.
const DELAY_BETWEEN = 9;

// 'green', 'amber' or 'red' for the signal numbered `index`, `time` seconds into the match.
export function getSignalColour(time, index) {
  const moment = (time + index * DELAY_BETWEEN) % CYCLE;
  if (moment < green) return 'green';
  return moment < green + amber ? 'amber' : 'red';
}
