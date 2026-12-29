import { SHARPNESS } from '../../shared/config.js';

// How many pixels are drawn for each point of the screen. Starts as sharp as the screen, up to `most`, and calls
// `onChange` with fewer once the street does not run smoothly any more. Never goes back up, or it would keep changing.
export function createSharpness({ screen, most, onChange }) {
  let ratio = Math.min(screen, most);
  // The seconds that the latest frames took.
  let times = [];
  let toSettle = SHARPNESS.settling;
  let wasSlow = false;

  // The usual time of a frame. A single long one, while something loads, does not count.
  const getMiddle = () => [...times].sort((one, other) => one - other)[times.length >> 1];

  // Call once per frame while driving.
  function watch(frameTime) {
    if (ratio <= SHARPNESS.least || frameTime <= 0) return;
    if (toSettle > 0) {
      toSettle--;
      return;
    }
    times.push(frameTime);
    if (times.length < SHARPNESS.frames) return;
    const isSlow = getMiddle() > SHARPNESS.slowFrame;
    times = [];
    const isStillSlow = isSlow && wasSlow;
    wasSlow = isSlow && !isStillSlow;
    if (!isStillSlow) return;
    ratio = Math.max(SHARPNESS.least, ratio - SHARPNESS.step);
    onChange(ratio);
  }

  return { getRatio: () => ratio, watch };
}
