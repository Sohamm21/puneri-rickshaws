const MOST_KEPT = 5;

// Keeps how many seconds a message needs from the server to this page.
export function createLineDelay() {
  let roundTrips = [];

  // Takes the seconds that a message took there and back.
  function add(seconds) {
    roundTrips = [...roundTrips, seconds].slice(-MOST_KEPT);
  }

  // The quickest of the last few counts, as it does in clockGuess.js.
  function read() {
    return roundTrips.length === 0 ? 0 : Math.min(...roundTrips) / 2;
  }

  // The milliseconds of the last count, there and back, or null before the first.
  function readLatest() {
    return roundTrips.length === 0 ? null : roundTrips.at(-1) * 1000;
  }

  return { add, read, readLatest };
}
