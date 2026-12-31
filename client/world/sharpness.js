import { SHARPNESS } from '../../shared/config.js';
import { createFrameWatch } from './frameWatch.js';

// How many pixels are drawn for each point of the screen. Starts as sharp as the screen, up to `most`, and calls
// `onChange` with fewer once the street does not run smoothly any more. Never goes back up, or it would keep changing.
export function createSharpness({ screen, most, onChange }) {
  let ratio = Math.min(screen, most);
  const watchFrames = createFrameWatch(SHARPNESS, () => {
    ratio = Math.max(SHARPNESS.least, ratio - SHARPNESS.step);
    onChange(ratio);
  });

  // Call once per frame while driving.
  function watch(frameTime) {
    if (ratio > SHARPNESS.least) watchFrames(frameTime);
  }

  return { getRatio: () => ratio, watch };
}
