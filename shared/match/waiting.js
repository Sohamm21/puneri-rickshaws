import { PASSENGER_KINDS, PASSENGERS } from '../config.js';

const { trip: TRIP } = PASSENGERS;
const KINDS = Object.keys(PASSENGER_KINDS);

// Metres of road between two spots of kerbSpots.js.
export function getTripMetres(from, to) {
  return Math.abs(to.distance - from.distance);
}

// The passengers who wait at the kerb. `spots` are those of kerbSpots.js, `random` returns numbers from
// 0 to 1, and `startDistance` is where on the road everybody starts. Each passenger is { id, kind,
// spot, to, stinginess, talks }, where `spot` and `to` are numbers of spots, and `talks` is for
// talks.js.
export function createWaiting(spots, { random, startDistance }) {
  const passengers = [];
  let lastId = 0;
  let pause = PASSENGERS.returnDelay;
  const pick = (list) => list[Math.floor(random() * list.length)];

  // Where somebody who stands at `from` wants to go, more often than not to a place with a name.
  function chooseDestination(from) {
    const inReach = [...spots.keys()].filter((i) => {
      const metres = getTripMetres(from, spots[i]);
      return metres >= TRIP.shortest && metres <= TRIP.longest;
    });
    const named = inReach.filter((i) => spots[i].name !== null);
    const wantsNamed = random() < PASSENGERS.namedShare && named.length > 0;
    return pick(wantsNamed ? named : inReach);
  }

  // Numbers of the spots that are far enough from everybody who waits and from all rickshaws.
  function findFree(places) {
    const isFree = (spot) =>
      passengers.every(
        (other) => getTripMetres(spots[other.spot], spot) >= PASSENGERS.spacing
      ) &&
      places.every(
        ({ x, z }) => Math.hypot(spot.x - x, spot.z - z) >= PASSENGERS.rickshawRoom
      );
    return [...spots.keys()].filter((i) => isFree(spots[i]));
  }

  // Lets somebody wait at the free spot that is nearest to `wanted` metres along the road.
  function add(wanted, places) {
    const free = findFree(places);
    if (free.length === 0) return;
    const awayFrom = (i) => Math.abs(spots[i].distance - wanted);
    const spot = free.reduce((best, i) => (awayFrom(i) < awayFrom(best) ? i : best));
    passengers.push({
      id: ++lastId,
      kind: pick(KINDS),
      spot,
      to: chooseDestination(spots[spot]),
      stinginess: random(),
      talks: new Map()
    });
  }

  // Any place on the road, each as likely as the others.
  function chooseDistance() {
    const distances = spots.map(({ distance }) => distance);
    const [first, last] = [Math.min(...distances), Math.max(...distances)];
    return first + random() * (last - first);
  }

  // The first ones: one for each player not far from the start, and a few more anywhere.
  function fill(playerCount) {
    for (let i = 0; i < playerCount; i++) {
      add(startDistance + PASSENGERS.firstFrom + i * PASSENGERS.firstGap, []);
    }
    for (let i = 0; i < PASSENGERS.extraWaiting; i++) add(chooseDistance(), []);
  }

  // Somebody got in or walked off. Someone else comes a little later, somewhere else.
  function remove(passenger) {
    passengers.splice(passengers.indexOf(passenger), 1);
    pause = PASSENGERS.returnDelay;
  }

  // Call every step. `places` are where all rickshaws are.
  function update(dt, places, playerCount) {
    if (passengers.length >= playerCount + PASSENGERS.extraWaiting) return;
    pause -= dt;
    if (pause > 0) return;
    pause = PASSENGERS.returnDelay;
    add(chooseDistance(), places);
  }

  return { passengers, fill, remove, update };
}
