import { hasTeams } from './modes.js';
import { DEFAULT_VEHICLE } from './vehicles.js';

// How many of so many players ride a bike. They get the extra one, because they are weaker.
export function countBikes(playerCount) {
  return Math.ceil(playerCount / 2);
}

// The list in another order. `random` returns numbers from 0 to 1.
function shuffle(list, random) {
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[other]] = [shuffled[other], shuffled[i]];
  }
  return shuffled;
}

// Draws what everybody drives in a match of this mode, as a Map of vehicles.js ids by player id.
// `players` lists [id, { isConnected }]. With teams both are equally large, also when only those are
// counted who are there now, because the others may never come back.
export function drawVehicles(mode, players, random) {
  const seats = [...players];
  if (!hasTeams(mode)) return new Map(seats.map(([id]) => [id, DEFAULT_VEHICLE]));
  const isHere = ([, { isConnected }]) => isConnected;
  const inTurn = [
    ...shuffle(seats.filter(isHere), random),
    ...shuffle(
      seats.filter((seat) => !isHere(seat)),
      random
    )
  ];
  return new Map(inTurn.map(([id], i) => [id, i % 2 === 0 ? 'bike' : 'auto']));
}
