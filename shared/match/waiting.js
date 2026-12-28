import { PASSENGER_KINDS, PASSENGERS } from '../config.js';
import { MAIN_ROAD } from './kerbSpots.js';

const { trip: TRIP } = PASSENGERS;
const KINDS = Object.keys(PASSENGER_KINDS);

// The passengers who wait at the kerb. `spots` are those of kerbSpots.js, `random` returns numbers from
// 0 to 1, `getTripMetres` is that of tripMetres.js, and `startDistance` is where on the road everybody starts. Each passenger is { id, kind,
// spot, to, stinginess, talks }, where `spot` and `to` are numbers of spots, and `talks` is for
// talks.js.
export function createWaiting(spots, { random, getTripMetres, startDistance }) {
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
        ({ spot: other }) =>
          Math.hypot(spots[other].x - spot.x, spots[other].z - spot.z) >=
          PASSENGERS.spacing
      ) &&
      places.every(
        ({ x, z }) => Math.hypot(spot.x - x, spot.z - z) >= PASSENGERS.rickshawRoom
      );
    return [...spots.keys()].filter((i) => isFree(spots[i]));
  }

  // Lets somebody wait at the spot with this number, if there is one.
  function addAt(spot) {
    if (spot === undefined) return;
    passengers.push({
      id: ++lastId,
      kind: pick(KINDS),
      spot,
      to: chooseDestination(spots[spot]),
      stinginess: random(),
      talks: new Map()
    });
  }

  // Lets somebody wait at the free spot that is nearest to `wanted` metres along the main road.
  function addNear(wanted) {
    const free = findFree([]).filter((i) => spots[i].road === MAIN_ROAD);
    const awayFrom = (i) => Math.abs(spots[i].distance - wanted);
    addAt(free.sort((one, other) => awayFrom(one) - awayFrom(other))[0]);
  }

  // Lets somebody wait at any free spot, some of the time beside one of the smaller roads.
  function addAnywhere(places) {
    const free = findFree(places);
    const wantsMain = random() >= PASSENGERS.sideRoadShare;
    const wanted = free.filter((i) => (spots[i].road === MAIN_ROAD) === wantsMain);
    addAt(pick(wanted.length > 0 ? wanted : free));
  }

  // The first ones: one for each player not far from the start, and a few more anywhere.
  function fill(playerCount) {
    for (let i = 0; i < playerCount; i++) {
      addNear(startDistance + PASSENGERS.firstFrom + i * PASSENGERS.firstGap);
    }
    for (let i = 0; i < PASSENGERS.extraWaiting; i++) addAnywhere([]);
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
    addAnywhere(places);
  }

  return { passengers, fill, remove, update };
}
