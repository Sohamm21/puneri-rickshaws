// The times of day that a game can take place in. How each one looks is in client/world/daylight.js.
export const TIMES_OF_DAY = ['day', 'golden', 'blue'];

// Falls back to daytime for anything that is not in the list.
export function cleanTimeOfDay(name) {
  return TIMES_OF_DAY.includes(name) ? name : TIMES_OF_DAY[0];
}

// Whether more vehicles are on the road, because people go out or home.
export function isEvening(name) {
  return name === 'golden' || name === 'blue';
}

// Picks a time of day at random, but not `last` again. `random` gives numbers from 0 up to 1.
export function pickTimeOfDay(last = null, random = Math.random) {
  const choices = TIMES_OF_DAY.filter((name) => name !== last);
  return choices[Math.floor(random() * choices.length)];
}
