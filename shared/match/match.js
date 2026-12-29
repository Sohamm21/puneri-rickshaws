import { FARES, IGNITION, MATCH, PASSENGERS } from '../config.js';
import { createRandom } from '../random.js';
import { getDemand, getQuotes } from './fares.js';
import { findKerbSpots } from './kerbSpots.js';
import { createPotholeCheck } from './potholeHits.js';
import { rankPlayers } from './ranking.js';
import { createStopWatch } from './stopWatch.js';
import {
  countDown,
  endTalk,
  forgetTalk,
  isDoneWith,
  makeQuote,
  settleTalks,
  startTalk
} from './talks.js';
import {
  createTrip,
  scarePassenger,
  shakePassenger,
  smokePassenger,
  updateTrip
} from './trip.js';
import { createTeamScore } from './teamScore.js';
import { createTripMetres } from './tripMetres.js';
import { createWaiting } from './waiting.js';

const getApart = (one, other) => Math.hypot(one.x - other.x, one.z - other.z);

// One match: its clock, passengers, trips and money. The server runs it
// for a room, and the page itself for somebody who drives alone. `players` are { id, name }, and the
// same `seed` brings the same passengers. The most money wins, unless `hasTeams` is set: then the teams of
// teamScore.js play, and each player also has a `vehicle`.
export function createMatch(map, { seed, players, hasTeams = false }) {
  const spots = findKerbSpots(map);
  const random = createRandom(seed);
  const getTripMetres = createTripMetres(map);
  const startDistance = map.road.spawn;
  const waiting = createWaiting(spots, { random, getTripMetres, startDistance });
  const drivers = new Map(
    players.map(({ id, name, vehicle }) => [
      id,
      {
        id,
        name,
        vehicle,
        money: 0,
        trips: 0,
        refused: 0,
        potholes: 0,
        trip: null,
        place: null,
        hasStopped: createStopWatch(),
        isNewPothole: createPotholeCheck(map.potholes)
      }
    ])
  );
  const teams = hasTeams ? createTeamScore(players) : null;
  let events = [];
  // More than the clock shows while the engines are still starting, so that nobody loses time to that.
  let timeLeft = MATCH.length + IGNITION.length;
  waiting.fill(drivers.size);

  const isOver = () => timeLeft <= 0 || Boolean(teams?.isOver());
  // Something to tell the driver `to`, or everybody if that is null.
  const tell = (to, type, details = {}) => events.push({ to, type, ...details });

  function turnDown(passenger, driver) {
    if (endTalk(passenger, driver.id)) driver.refused++;
  }

  // Starts and ends the talk between a driver and somebody at the kerb, depending on where he is.
  function meet(driver, passenger, isStopped) {
    const { place } = driver;
    const spot = spots[passenger.spot];
    const apart = place ? getApart(place, spot) : Infinity;
    const talk = passenger.talks.get(driver.id);
    if (apart > PASSENGERS.leaveReach) {
      if (talk && talk.timeLeft !== null) turnDown(passenger, driver);
      forgetTalk(passenger, driver.id);
      return;
    }
    if (driver.trip || !isStopped || apart > PASSENGERS.pickupReach) return;
    const metres = getTripMetres(spot, spots[passenger.to]);
    startTalk(passenger, driver.id, getQuotes(metres, getDemand(timeLeft)));
  }

  function pickUp(passenger, driver, amount) {
    const metres = getTripMetres(spots[passenger.spot], spots[passenger.to]);
    driver.trip = createTrip(passenger, { amount, metres });
    waiting.remove(passenger);
    tell(driver.id, 'pickedUp', { kind: passenger.kind });
  }

  // Lets a passenger answer the drivers beside them.
  function answer(passenger) {
    const settled = settleTalks(passenger);
    if (!settled) return;
    const { winner, amount, others, askedAgain, refused, isLeaving } = settled;
    if (winner !== null) {
      pickUp(passenger, drivers.get(winner), amount);
      for (const id of others) tell(id, 'undercut');
      return;
    }
    const { kind } = passenger;
    for (const id of askedAgain) tell(id, 'tooHigh', { kind });
    for (const id of refused) tell(id, 'walkedOff', { kind });
    if (isLeaving) waiting.remove(passenger);
  }

  // Ends the talks of drivers who said nothing in time. Without a driver left to hope for, the passenger
  // walks off.
  function endSilence(passenger, dt) {
    for (const id of countDown(passenger, dt)) {
      turnDown(passenger, drivers.get(id));
      tell(id, 'tooSlow', { kind: passenger.kind });
    }
    const isHopeless = [...drivers.keys()].every((id) => isDoneWith(passenger, id));
    if (isHopeless) waiting.remove(passenger);
    return !isHopeless;
  }

  function dropOff(driver) {
    const { amount } = driver.trip;
    driver.money += amount;
    driver.trips++;
    driver.trip = null;
    tell(driver.id, 'paid', { amount });
  }

  // The passenger gets off without paying.
  function cancel(driver, reason) {
    driver.trip = null;
    tell(driver.id, 'cancelled', { reason });
  }

  // Moves the clock on. Whoever still has somebody on board at the end is not paid for them.
  function countTime(dt) {
    const wasRush = timeLeft <= MATCH.rushLength;
    timeLeft = Math.max(0, timeLeft - dt);
    if (!wasRush && timeLeft <= MATCH.rushLength) tell(null, 'rushHour');
    if (!isOver()) return;
    for (const driver of drivers.values()) if (driver.trip) cancel(driver, 'time');
  }

  // Counts the scores of the teams, and lets everybody know when one of them is about to win.
  function countTeams() {
    for (const team of teams?.update([...drivers.values()], timeLeft <= 0) ?? []) {
      for (const { id, vehicle } of drivers.values()) {
        tell(id, 'teamClose', { team, isOwn: team === vehicle });
      }
    }
  }

  // Goes on by `dt` seconds. `places` is a Map of where every driver is, as { x, z } by their id.
  // Whoever is not in it has lost the connection.
  function update(dt, places) {
    if (isOver()) return;
    countTime(dt);
    if (isOver()) {
      countTeams();
      return;
    }
    for (const driver of drivers.values()) {
      driver.place = places.get(driver.id) ?? null;
      const isStopped = driver.hasStopped(dt, driver.place);
      if (driver.trip) {
        updateTrip(driver.trip, dt);
        const isThere =
          isStopped &&
          getApart(driver.place, spots[driver.trip.to]) <= PASSENGERS.dropReach;
        if (isThere) dropOff(driver);
      }
      for (const passenger of waiting.passengers) meet(driver, passenger, isStopped);
    }
    for (const passenger of [...waiting.passengers]) {
      if (endSilence(passenger, dt)) answer(passenger);
    }
    waiting.update(dt, [...places.values()], drivers.size);
    countTeams();
  }

  // A driver asks for the quote numbered `option` of FARES.quotes. Anything may come in here.
  function quote(id, option) {
    if (isOver() || !Object.hasOwn(FARES.quotes, option) || !Number.isInteger(option))
      return;
    for (const passenger of waiting.passengers) makeQuote(passenger, id, option);
  }

  // The page of a driver says that a wheel hit the pothole numbered `index` hard.
  function hitPothole(id, index) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    if (!driver.isNewPothole(index, driver.place, MATCH.length - timeLeft)) return;
    driver.potholes++;
    if (!driver.trip) return;
    if (shakePassenger(driver.trip)) cancel(driver, 'potholes');
    else tell(id, 'pothole', { left: PASSENGERS.potholes.most - driver.trip.potholes });
  }

  // A driver's auto drove into the smoke of the bike of the driver `by`, as already judged by somebody else.
  function smoke(id, by) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    const { trip } = driver;
    const hasEnough = trip !== null && smokePassenger(trip);
    tell(id, 'smoked', { left: trip && PASSENGERS.smoke.most - trip.clouds });
    tell(by, 'smokeHit', { name: driver.name });
    if (hasEnough) cancel(driver, 'smoke');
  }

  // A driver crashed with a vehicle, as already judged by somebody else.
  function crash(id, hardness) {
    const trip = drivers.get(id)?.trip;
    if (!trip || isOver()) return;
    scarePassenger(trip, hardness);
    tell(id, 'crashed');
  }

  // A driver ran somebody over, also judged already.
  function knockDown(id) {
    const driver = drivers.get(id);
    if (driver?.trip && !isOver()) cancel(driver, 'knockdown');
  }

  // The bike of a driver went over, and nobody gets back on after that.
  function fall(id) {
    const driver = drivers.get(id);
    if (driver?.trip && !isOver()) cancel(driver, 'fall');
  }

  // Somebody left for good, and whoever sat on their back seat is gone too.
  function leave(id) {
    if (drivers.has(id)) teams?.leave(drivers.get(id));
    drivers.delete(id);
    for (const { talks } of waiting.passengers) talks.delete(id);
  }

  // What has happened since the last call, as { to, type } with details.
  function takeEvents() {
    const taken = events;
    events = [];
    return taken;
  }

  // The talk of a driver as he may see it: the quotes in rupees and the highest that is left.
  function describeOffer(id) {
    for (const { id: passenger, kind, to, spot, talks } of waiting.passengers) {
      const talk = talks.get(id);
      if (!talk || talk.timeLeft === null) continue;
      const { quotes, most, round } = talk;
      const metres = Math.round(getTripMetres(spots[spot], spots[to]));
      const hasQuoted = talk.quote !== null;
      return { passenger, kind, to, metres, quotes, most, round, hasQuoted };
    }
    return null;
  }

  // Everything that the page of a driver may know. Places are numbers of kerbSpots.js.
  function getView(id) {
    const trip = drivers.get(id)?.trip ?? null;
    return {
      isOver: isOver(),
      timeLeft,
      players: rankPlayers(drivers.values()).map(
        ({ id: playerId, name, vehicle, money, trips, refused, potholes, rank }) => ({
          id: playerId,
          name,
          ...(teams && { vehicle }),
          money,
          trips,
          refused,
          potholes,
          rank
        })
      ),
      // `isLost` is somebody who only waits for the others now.
      passengers: waiting.passengers.map((passenger) => ({
        id: passenger.id,
        kind: passenger.kind,
        spot: passenger.spot,
        isLost: isDoneWith(passenger, id)
      })),
      offer: describeOffer(id),
      trip: trip && {
        passenger: trip.passenger,
        to: trip.to,
        kind: trip.kind,
        amount: trip.amount,
        mood: Math.round(trip.mood),
        potholes: trip.potholes
      },
      ...(teams && { teams: teams.getView() })
    };
  }

  return {
    update,
    quote,
    hitPothole,
    crash,
    knockDown,
    fall,
    smoke,
    leave,
    takeEvents,
    getView,
    isOver
  };
}
