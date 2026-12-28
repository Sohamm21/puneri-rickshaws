// Milliseconds of work after which the page gets a chance to draw. A frame takes about 16.
const MOST_AT_ONCE = 7;

const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

// Lets long work be done in small steps, so that the picture keeps moving. Call and await what it
// returns between two steps. It only takes a break when enough has been done.
export function createBreaks() {
  let startedAt = performance.now();
  return async function takeBreak() {
    if (performance.now() - startedAt < MOST_AT_ONCE) return;
    await wait(0);
    startedAt = performance.now();
  };
}
