// Finds out whether pictures come too slowly. Returns a function to call with the seconds that each frame took.
// `onSlow` is called when the usual one of so many `frames` took longer than `slowFrame` seconds, `inRow` times. The
// first `settling` frames do not count.
export function createFrameWatch({ settling, frames, slowFrame, inRow }, onSlow) {
  let toSettle = settling;
  let slowOnes = 0;
  // The seconds that the latest frames took.
  let times = [];

  // The usual time of a frame. A single long one, while something loads, does not count.
  const getMiddle = () => [...times].sort((one, other) => one - other)[times.length >> 1];

  return function watch(frameTime) {
    if (frameTime <= 0) return;
    if (toSettle > 0) {
      toSettle--;
      return;
    }
    times.push(frameTime);
    if (times.length < frames) return;
    slowOnes = getMiddle() > slowFrame ? slowOnes + 1 : 0;
    times = [];
    if (slowOnes < inRow) return;
    slowOnes = 0;
    onSlow();
  };
}
