const MEASURED_EVERY = 2;
const MOST_KEPT = 5;

// Measures how many seconds a message needs from the server to this page. `ping` calls back with the
// milliseconds that a message took there and back.
export function createLineDelay(ping) {
  let roundTrips = [];
  let nextTime = 0;

  // Call often, with the time in seconds. It only asks the server now and then.
  function measure(now) {
    if (now < nextTime) return;
    nextTime = now + MEASURED_EVERY;
    ping((milliseconds) => {
      roundTrips = [...roundTrips, milliseconds / 1000].slice(-MOST_KEPT);
    });
  }

  // The quickest of the last few counts, as it does in clockGuess.js.
  function read() {
    return roundTrips.length === 0 ? 0 : Math.min(...roundTrips) / 2;
  }

  // The milliseconds of the last count, there and back, or null before the first.
  function readLatest() {
    return roundTrips.length === 0 ? null : roundTrips.at(-1) * 1000;
  }

  return { measure, read, readLatest };
}
