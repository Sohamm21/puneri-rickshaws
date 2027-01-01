import { DUEL, PASSENGER_KINDS, PASSENGERS } from '../config.js';
import { MAIN_ROAD } from './kerbSpots.js';
import { lerp } from '../math.js';
import { isDoneWith } from './talks.js';

const KINDS = Object.keys(PASSENGER_KINDS);

// The passengers who wait at the kerb. `spots` are those of kerbSpots.js, `random` returns numbers from
// 0 to 1, `getTripMetres` is that of tripMetres.js, and `startDistance` is where on the road everybody starts. With `findFairest` of
// fairSpots.js it is a duel between two. Each passenger is { id, kind, spot, to, stinginess, patience, talks }, where `spot` and
// `to` are numbers of spots, `patience` is the seconds until they give up, and `talks` is for talks.js
// and `bargain` for bargain.js.
export function createWaiting(
  spots,
  { random, getTripMetres, startDistance, findFairest = null }
) {
  const { shortest, longest } = findFairest ? DUEL.trip : PASSENGERS.trip;
  const passengers = [];
  // The numbers of the last ones who left on foot.
  const walkedOff = [];
  let lastId = 0;
  let pause = PASSENGERS.returnDelay;
  const pick = (list) => list[Math.floor(random() * list.length)];

  // Where somebody who stands at `from` wants to go, more often than not to a place with a name.
  function chooseDestination(from) {
    const inReach = [...spots.keys()].filter((i) => {
      const metres = getTripMetres(from, spots[i]);
      return metres >= shortest && metres <= longest;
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
      patience: lerp(PASSENGERS.patience.shortest, PASSENGERS.patience.longest, random()),
      talks: new Map(),
      bargain: null
    });
  }

  // Lets somebody wait at any free spot of the main road on the stretch that begins at `from` metres, or at the one
  // nearest to it if there is none.
  function addOnStretch(from) {
    const free = findFree([]).filter((i) => spots[i].road === MAIN_ROAD);
    const to = from + PASSENGERS.firstStretch;
    const onStretch = free.filter(
      (i) => spots[i].distance >= from && spots[i].distance <= to
    );
    const awayFrom = (i) => Math.abs(spots[i].distance - from);
    const nearest = free.sort((one, other) => awayFrom(one) - awayFrom(other))[0];
    addAt(onStretch.length > 0 ? pick(onStretch) : nearest);
  }

  // Whether two still compete. One of them may have left the match.
  const isDuel = (playerCount) => findFairest !== null && playerCount === 2;

  // Lets somebody wait at any free spot, some of the time beside one of the smaller roads. In a duel it is about as far
  // from both, unless one of them has lost the connection.
  function addAnywhere(places) {
    const everywhere = findFree(places);
    const free = isDuel(places.length) ? findFairest(everywhere, places) : everywhere;
    const wantsMain = random() >= PASSENGERS.sideRoadShare;
    const wanted = free.filter((i) => (spots[i].road === MAIN_ROAD) === wantsMain);
    addAt(pick(wanted.length > 0 ? wanted : free));
  }

  // The first ones: one for each player not far from the start, and a few more anywhere. In a duel there is only the
  // first of them.
  function fill(playerCount) {
    if (isDuel(playerCount)) {
      addOnStretch(startDistance + PASSENGERS.firstFrom);
      return;
    }
    for (let i = 0; i < playerCount; i++) {
      addOnStretch(startDistance + PASSENGERS.firstFrom + i * PASSENGERS.firstGap);
    }
    for (let i = 0; i < PASSENGERS.extraWaiting; i++) addAnywhere([]);
  }

  // Somebody got in or walked off. Someone else comes a little later, somewhere else.
  function remove(passenger) {
    passengers.splice(passengers.indexOf(passenger), 1);
    pause = PASSENGERS.returnDelay;
  }

  // The same for somebody who leaves on foot, because nobody is driving them.
  function walkOff(passenger) {
    remove(passenger);
    walkedOff.push(passenger.id);
    if (walkedOff.length > PASSENGERS.walkedOffKept) walkedOff.shift();
  }

  // Lets a passenger whom nobody is coming for wait for another `dt` seconds. They leave when that is too long.
  function loseTime(passenger, dt) {
    passenger.patience -= dt;
    if (passenger.patience <= 0) walkOff(passenger);
  }

  // Whether as many wait as should. In a duel only those count whom both can still win, or somebody who was too slow
  // would have nobody to drive to.
  function isFull(playerIds) {
    const most = playerIds.length + PASSENGERS.extraWaiting;
    if (passengers.length >= most) return true;
    if (!isDuel(playerIds.length)) return false;
    const isForBoth = (passenger) => !playerIds.some((id) => isDoneWith(passenger, id));
    return passengers.filter(isForBoth).length >= DUEL.waiting;
  }

  // Call every step. `places` are where all rickshaws are, and `playerIds` are those of everybody in the match.
  function update(dt, places, playerIds) {
    if (isFull(playerIds)) return;
    pause -= dt;
    if (pause > 0) return;
    pause = PASSENGERS.returnDelay;
    addAnywhere(places);
  }

  return { passengers, walkedOff, fill, remove, walkOff, loseTime, update };
}
