import {
  BARGAIN,
  FARES,
  GUTKA,
  HONKING,
  IGNITION,
  MATCH,
  PASSENGERS,
  ROOM
} from '../config.js';
import { createRandom } from '../random.js';
import { giveAwards } from './awards.js';
import { getBids, makeMove, updateBargain } from './bargain.js';
import { createFairSpots } from './fairSpots.js';
import { getDemand, getQuotes } from './fares.js';
import { createGoalScore } from './goal.js';
import { createHornMemory, isHonkMinded, isHonkNews } from './honks.js';
import { findKerbSpots } from './kerbSpots.js';
import { createPotholeCheck } from './potholeHits.js';
import { rankPlayers } from './ranking.js';
import { createRoadMetres } from './roadMetres.js';
import { createStopWatch } from './stopWatch.js';
import {
  countDown,
  endTalk,
  forgetTalk,
  isDoneWith,
  listOpen,
  makeQuote,
  refuseForGood,
  settleTalks,
  startTalk
} from './talks.js';
import {
  createTrip,
  honkAtPassenger,
  isNearlyThere,
  scarePassenger,
  shakePassenger,
  smokePassenger,
  spitAtPassenger,
  updateTrip
} from './trip.js';
import { createTeamScore } from './teamScore.js';
import { createTripMetres } from './tripMetres.js';
import { createWaiting } from './waiting.js';

const getApart = (one, other) => Math.hypot(one.x - other.x, one.z - other.z);

// One match: its clock, passengers, trips and money. The server runs it
// for a room, and the page itself for somebody who drives alone. `players` are { id, name }, and the
// same `seed` brings the same passengers. The most money wins, unless `hasTeams` is set: then the teams of
// teamScore.js play, and each player also has a `vehicle`. Somebody alone can have a `goal` of goal.js, which also says
// how long the match lasts, and ends it once it is reached.
export function createMatch(map, { seed, players, hasTeams = false, goal = null }) {
  const length = goal?.length ?? MATCH.length;
  const spots = findKerbSpots(map);
  const random = createRandom(seed);
  const getTripMetres = createTripMetres(map);
  const measureFrom = createRoadMetres(map);
  const startDistance = map.road.spawn;
  const isDuel = players.length === 2 && !hasTeams;
  const waiting = createWaiting(spots, {
    random,
    getTripMetres,
    startDistance,
    findFairest: isDuel ? createFairSpots(map, spots) : null
  });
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
        // What the awards at the end are for, by the names of AWARDS.
        counts: {
          ranOver: 0,
          crashes: 0,
          honks: 0,
          lost: 0,
          tips: 0,
          spitHits: 0,
          smokeHits: 0,
          falls: 0
        },
        horn: createHornMemory(),
        // How often an auto driver can still spit. Only counted with teams.
        spits: GUTKA.spits,
        trip: null,
        place: null,
        // Seconds since the connection was lost.
        awayFor: 0,
        hasStopped: createStopWatch(),
        isNewPothole: createPotholeCheck(map.potholes)
      }
    ])
  );
  const teams = hasTeams ? createTeamScore(players) : null;
  const goalScore = goal ? createGoalScore(goal) : null;
  let events = [];
  // More than the clock shows while the engines are still starting, so that nobody loses time to that.
  let timeLeft = length + IGNITION.length;
  waiting.fill(drivers.size);

  const isOver = () =>
    timeLeft <= 0 || Boolean(teams?.isOver()) || Boolean(goalScore?.isReached());
  // Something to tell the driver `to`, or everybody if that is null.
  const tell = (to, type, details = {}) => events.push({ to, type, ...details });
  if (goal) tell(null, 'goalSet', { goal });
  // Lets all others read what has happened to a driver. `news` is a reason of `cancel`, or 'ranOver'.
  function spread(news, { id, name }, by = null) {
    for (const other of drivers.keys())
      if (other !== id) tell(other, 'news', { news, name, by });
  }

  // The ids of the drivers whom passengers can still hope for: not those who have been away for a while, unless
  // everybody is.
  function listExpected() {
    const there = [...drivers.values()].filter(({ awayFor }) => awayFor < ROOM.awayTime);
    return there.length > 0 ? there.map(({ id }) => id) : [...drivers.keys()];
  }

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
    tell(driver.id, 'pickedUp', { kind: passenger.kind, amount });
  }

  // Whether a free driver within `reach` metres of a passenger can still win them.
  function isComing({ id, trip, place }, passenger, reach) {
    return (
      !trip &&
      place !== null &&
      !isDoneWith(passenger, id) &&
      getApart(place, spots[passenger.spot]) <= reach
    );
  }

  // Lets those who wait lose patience, unless somebody talks to them or is nearly there.
  function losePatience(dt) {
    const { comingReach } = PASSENGERS.patience;
    for (const passenger of [...waiting.passengers]) {
      const hasHope =
        listOpen(passenger).length > 0 ||
        [...drivers.values()].some((driver) => isComing(driver, passenger, comingReach));
      if (!hasHope) waiting.loseTime(passenger, dt);
    }
  }

  // Whether a passenger who has heard a price still waits, because another free driver is on the way.
  function waitsForRival(passenger, dt) {
    const open = listOpen(passenger);
    if (hasTeams || open.length !== 1 || open[0][1].quote === null || open[0][1].bid) {
      passenger.waited = 0;
      return false;
    }
    const isRival = (driver) =>
      driver.id !== open[0][0] && isComing(driver, passenger, BARGAIN.comingReach);
    passenger.waited = (passenger.waited ?? 0) + dt;
    return passenger.waited <= BARGAIN.waitTime && [...drivers.values()].some(isRival);
  }

  // Lets the drivers beside a passenger go lower in turns. Returns whether that is still going on.
  function bargain(passenger, dt) {
    if (hasTeams) return false;
    const { gaveUp, undercut, price } = updateBargain(passenger, dt);
    for (const id of gaveUp) giveUp(drivers.get(id));
    for (const id of undercut) loseTo(price.leader, price.amount, id);
    return passenger.bargain !== null;
  }

  // Tells a driver who has the passenger now, and for how much.
  function loseTo(winner, amount, id) {
    tell(id, 'undercut', { name: drivers.get(winner).name, amount });
  }

  function giveUp(driver) {
    driver.refused++;
    tell(driver.id, 'gaveUp');
  }

  // Lets a passenger answer the drivers beside them.
  function answer(passenger) {
    const settled = settleTalks(passenger);
    if (!settled) return;
    const { winner, amount, others, askedAgain, refused, isLeaving } = settled;
    if (winner !== null) {
      pickUp(passenger, drivers.get(winner), amount);
      for (const id of others) loseTo(winner, amount, id);
      return;
    }
    const { kind } = passenger;
    for (const id of askedAgain) tell(id, 'tooHigh', { kind });
    for (const id of refused) tell(id, 'walkedOff', { kind });
    if (isLeaving) waiting.walkOff(passenger);
  }

  // Ends the talks of drivers who said nothing in time. Without a driver left to hope for, the passenger
  // walks off.
  function endSilence(passenger, dt) {
    for (const id of countDown(passenger, dt)) {
      turnDown(passenger, drivers.get(id));
      tell(id, 'tooSlow', { kind: passenger.kind });
    }
    const isHopeless = listExpected().every((id) => isDoneWith(passenger, id));
    if (isHopeless) waiting.walkOff(passenger);
    return !isHopeless;
  }

  function dropOff(driver) {
    const { amount, mood } = driver.trip;
    const tip = mood > PASSENGERS.tip.above ? PASSENGERS.tip.amount : 0;
    driver.money += amount + tip;
    driver.trips++;
    if (tip > 0) driver.counts.tips++;
    driver.trip = null;
    tell(driver.id, 'paid', { amount, tip });
  }

  // The passenger gets off without paying. `by` is the name of the rival who is to blame, if there is one.
  function cancel(driver, reason, by = null) {
    driver.trip = null;
    tell(driver.id, 'cancelled', by ? { reason, name: by } : { reason });
    if (reason === 'time') return;
    driver.counts.lost++;
    spread(reason, driver, by);
  }

  // Lets an auto driver buy gutka who has run short of it and stops at a paan stall.
  function refill(driver) {
    if (!teams || driver.vehicle !== 'auto' || driver.spits === GUTKA.spits) return;
    const isThere = map.paanStalls.some(
      (stall) => getApart(driver.place, stall) <= GUTKA.refillReach
    );
    if (!isThere) return;
    driver.spits = GUTKA.spits;
    tell(driver.id, 'refilled');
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

  // Counts how far the driver alone is on the way to the goal, and lets them know when they are nearly there.
  function countGoal() {
    if (!goalScore) return;
    for (const driver of drivers.values())
      if (goalScore.update(driver)) tell(driver.id, 'goalClose', { goal });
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
      driver.awayFor = driver.place ? 0 : driver.awayFor + dt;
      const isStopped = driver.hasStopped(dt, driver.place);
      if (isStopped) refill(driver);
      if (driver.trip) {
        const hasEnough = updateTrip(
          driver.trip,
          dt,
          driver.place !== null && !isStopped
        );
        const isThere =
          isStopped &&
          getApart(driver.place, spots[driver.trip.to]) <= PASSENGERS.dropReach;
        if (isThere) dropOff(driver);
        else if (hasEnough) cancel(driver, 'late');
      }
      for (const passenger of waiting.passengers) meet(driver, passenger, isStopped);
    }
    for (const passenger of [...waiting.passengers]) {
      if (bargain(passenger, dt)) continue;
      if (!endSilence(passenger, dt) || waitsForRival(passenger, dt)) continue;
      answer(passenger);
    }
    losePatience(dt);
    waiting.update(dt, [...places.values()], listExpected());
    countTeams();
    countGoal();
  }

  // A driver asks for the quote numbered `answer` of FARES.quotes, or makes a move of bargain.js. Anything may come in
  // here.
  function quote(id, answer) {
    if (isOver()) return;
    const isMove = typeof answer === 'string';
    if (!isMove && !(Number.isInteger(answer) && Object.hasOwn(FARES.quotes, answer)))
      return;
    for (const passenger of waiting.passengers) {
      if (isMove && makeMove(passenger, id, answer)) giveUp(drivers.get(id));
      if (!isMove && !passenger.bargain) makeQuote(passenger, id, answer);
    }
  }

  // The page of a driver says that a wheel hit the pothole numbered `index` hard.
  function hitPothole(id, index) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    if (!driver.isNewPothole(index, driver.place, length - timeLeft)) return;
    driver.potholes++;
    const { trip } = driver;
    if (!trip) return;
    if (shakePassenger(trip, map.potholes[index].depth)) cancel(driver, 'potholes');
    else tell(id, 'pothole', { mood: trip.mood });
  }

  // A driver's auto drove into the smoke of the bike of the driver `by`, as already judged by somebody else.
  function smoke(id, by) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    const { trip } = driver;
    const hasEnough = trip !== null && smokePassenger(trip);
    tell(id, 'smoked', { mood: trip && trip.mood });
    tell(by, 'smokeHit', { name: driver.name });
    if (drivers.has(by)) drivers.get(by).counts.smokeHits++;
    if (hasEnough) cancel(driver, 'smoke');
  }

  // Uses up one spit of an auto driver. Returns whether he had any left. Without teams he never runs out.
  function spit(id) {
    const driver = drivers.get(id);
    if (!driver || isOver() || driver.spits === 0) return false;
    if (teams) driver.spits--;
    return true;
  }

  // The gutka of the driver `by` landed on the bike of a driver, as already judged by somebody else.
  function spitAt(id, by) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    const { trip } = driver;
    const hasEnough = trip !== null && spitAtPassenger(trip);
    tell(id, 'spatOn', { mood: trip && trip.mood });
    tell(by, 'spitHit', { name: driver.name });
    if (drivers.has(by)) drivers.get(by).counts.spitHits++;
    if (hasEnough) cancel(driver, 'gutka');
  }

  // The upper beam of the driver `by` blinds others, as already judged by somebody else. `hits` are { id, side }, with a
  // side of shared/upperBeam.js. It costs them neither mood nor money.
  function blind(hits, by) {
    const flasher = drivers.get(by);
    const blinded = hits.filter(({ id }) => drivers.has(id));
    if (!flasher || blinded.length === 0 || isOver()) return;
    for (const { id, side } of blinded) {
      const { trip } = drivers.get(id);
      tell(id, 'blinded', { name: flasher.name, side, mood: trip && trip.mood });
    }
    tell(by, 'blindHit', { names: blinded.map(({ id }) => drivers.get(id).name) });
  }

  // Lets the passenger of a driver hear a horn that is too much for them: that of their own driver, or of the rival `by`.
  function annoy(driver, by = null) {
    const { trip } = driver;
    // The clock of the match, which runs backwards.
    const now = -timeLeft;
    if (!isHonkMinded(trip, now)) return;
    const cost = by ? HONKING.cost.rival : HONKING.cost.own;
    if (honkAtPassenger(trip, cost)) {
      cancel(driver, by ? 'rivalHorn' : 'horn', by?.name);
      return;
    }
    if (!isHonkNews(trip, now)) return;
    if (!by) {
      tell(driver.id, 'ownHorn', { mood: trip.mood });
      return;
    }
    tell(driver.id, 'honkedAt', { name: by.name, mood: trip.mood });
    tell(by.id, 'honkHit', { name: driver.name });
  }

  // A driver sounds the horn. It annoys the passengers of all rivals beside them, and their own one if they do not stop.
  function honk(id) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    driver.counts.honks++;
    const isTooMuch = driver.horn.isTooMuch(-timeLeft);
    if (driver.trip && isTooMuch) annoy(driver);
    if (!driver.place) return;
    for (const other of drivers.values()) {
      if (other === driver || !other.trip || !other.place) continue;
      if (hasTeams && other.vehicle === driver.vehicle) continue;
      if (getApart(driver.place, other.place) <= HONKING.reach) annoy(other, driver);
    }
  }

  // A driver crashed with a vehicle, as already judged by somebody else.
  function crash(id, hardness) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    driver.counts.crashes++;
    if (!driver.trip) return;
    const { trip } = driver;
    if (scarePassenger(trip, hardness)) cancel(driver, 'crash');
    else tell(id, 'crashed', { mood: trip.mood });
  }

  // A driver ran somebody over, also judged already.
  function knockDown(id) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    driver.counts.ranOver++;
    if (driver.trip) cancel(driver, 'knockdown');
    else spread('ranOver', driver);
  }

  // The page of a driver says that he ran over the passenger with this number at the kerb, who then never gets on with
  // him. The others can still pick them up.
  function runOver(id, number) {
    const driver = drivers.get(id);
    const passenger = waiting.passengers.find((one) => one.id === number);
    if (!driver?.place || !passenger || isOver()) return;
    if (getApart(driver.place, spots[passenger.spot]) > PASSENGERS.runOverReach) return;
    const isNew = !isDoneWith(passenger, id);
    if (isNew) refuseForGood(passenger, id);
    if (driver.trip || isNew) driver.counts.ranOver++;
    if (driver.trip) cancel(driver, 'knockdown');
    else if (isNew) {
      tell(id, 'ranOver');
      spread('ranOver', driver);
    }
  }

  // The bike of a driver went over. Nobody gets back on after that, unless they are nearly there.
  function fall(id) {
    const driver = drivers.get(id);
    if (!driver || isOver()) return;
    driver.counts.falls++;
    if (!driver.trip) return;
    const { trip, place } = driver;
    const staysOn =
      place !== null && isNearlyThere(trip, measureFrom(place)(spots[trip.to]));
    if (staysOn) tell(id, 'backOn');
    else cancel(driver, 'fall');
  }

  // Somebody left for good, and whoever sat on their back seat is gone too.
  function leave(id) {
    const driver = drivers.get(id);
    if (driver) {
      teams?.leave(driver);
      tell(null, 'left', { name: driver.name });
    }
    drivers.delete(id);
    for (const { talks } of waiting.passengers) talks.delete(id);
  }

  // What has happened since the last call, as { to, type } with details.
  function takeEvents() {
    const taken = events;
    events = [];
    return taken;
  }

  // Open bargaining as a driver may see it: the lowest price and whose it is, and what they can ask for themselves.
  function describeBargain(bargain, id) {
    const { amount, leader, turn } = bargain;
    return {
      amount,
      leader: drivers.get(leader)?.name ?? '',
      isLeading: leader === id,
      isOwnTurn: turn === id,
      bids: getBids(bargain)
    };
  }

  // The talk of a driver as he may see it: the quotes in rupees and the highest that is left.
  function describeOffer(id) {
    for (const waitingOne of waiting.passengers) {
      const { id: passenger, kind, to, spot, talks, bargain } = waitingOne;
      const talk = talks.get(id);
      if (!talk || talk.timeLeft === null) continue;
      const { quotes, most, round } = talk;
      const metres = Math.round(getTripMetres(spots[spot], spots[to]));
      const hasQuoted = talk.quote !== null;
      const offer = { passenger, kind, to, metres, quotes, most, round, hasQuoted };
      return bargain ? { ...offer, bargain: describeBargain(bargain, id) } : offer;
    }
    return null;
  }

  // Everything that the page of a driver may know. Places are numbers of kerbSpots.js.
  function getView(id) {
    const { trip = null, vehicle: ownVehicle, spits } = drivers.get(id) ?? {};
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
      // `isLost` is somebody who only waits for the others now, and `isLeavingSoon` who is about to give up.
      passengers: waiting.passengers.map((passenger) => ({
        id: passenger.id,
        kind: passenger.kind,
        spot: passenger.spot,
        isLost: isDoneWith(passenger, id),
        isLeavingSoon: passenger.patience <= PASSENGERS.patience.warning
      })),
      // The numbers of those who left the kerb on foot, unlike those whom somebody has picked up.
      walkedOff: [...waiting.walkedOff],
      offer: describeOffer(id),
      trip: trip && {
        passenger: trip.passenger,
        to: trip.to,
        kind: trip.kind,
        amount: trip.amount,
        // Never 0 for somebody who is still on board.
        mood: Math.ceil(trip.mood)
      },
      // One for each player, once it is over.
      ...(isOver() && drivers.size > 1 && { awards: giveAwards([...drivers.values()]) }),
      ...(teams && { teams: teams.getView() }),
      ...(goalScore && { goal: goalScore.getView(timeLeft) }),
      ...(teams && ownVehicle === 'auto' && { spits })
    };
  }

  return {
    update,
    quote,
    hitPothole,
    honk,
    crash,
    knockDown,
    runOver,
    fall,
    smoke,
    spit,
    spitAt,
    blind,
    leave,
    takeEvents,
    getView,
    isOver
  };
}
