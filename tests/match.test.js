import { describe, expect, it } from 'vitest';
import {
  BARGAIN,
  DUEL,
  FARES,
  GUTKA,
  HONKING,
  IGNITION,
  MATCH,
  PASSENGERS,
  ROOM,
  TEAMS
} from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { createMatch } from '../shared/match/match.js';
import { findPothole } from '../shared/match/potholeHits.js';
import { MAIN_ROAD } from '../shared/match/kerbSpots.js';
import { createTripMetres } from '../shared/match/tripMetres.js';
import { findStartSlots } from '../shared/street/startSlots.js';

const map = loadMap();
const spots = findKerbSpots(map);
const mainSpots = spots.filter(({ road }) => road === MAIN_ROAD);
const getTripMetres = createTripMetres(map);
const STEP = 0.1;
// The clock waits until the engines run, so a match lasts a little longer than its clock.
const WHOLE_MATCH = IGNITION.length + MATCH.length;
const NOWHERE = { x: 5000, z: 5000 };

// A match in which every driver can be put anywhere. `ids` are also their names.
function start(ids = ['a'], seed = 7, vehicles = null) {
  const players = ids.map((id, i) => ({ id, name: id, vehicle: vehicles?.[i] }));
  const match = createMatch(map, { seed, players, hasTeams: vehicles !== null });
  const places = new Map(ids.map((id) => [id, NOWHERE]));
  const events = [];
  // Lets some seconds go by.
  const wait = (seconds) => {
    for (let time = 0; time < seconds - STEP / 2; time += STEP)
      match.update(STEP, places);
    events.push(...match.takeEvents());
  };
  const view = (id = ids[0]) => match.getView(id);
  const go = (id, place, seconds = 0.8) => {
    places.set(id, place);
    wait(seconds);
  };
  const getTypes = (id) =>
    events.filter(({ to }) => to === id || to === null).map(({ type }) => type);
  return { match, places, wait, view, go, events, getTypes };
}

// Tries seeds until the first passenger is one that `isWanted` gets the answers of, for each quote.
function startWith(isWanted, ids = ['a'], vehicles = null) {
  for (let seed = 1; seed < 500; seed++) {
    const answers = FARES.quotes.map((_, option) => {
      const { match, view, go, wait } = start(ids, seed, vehicles);
      go('a', spots[view().passengers[0].spot]);
      match.quote('a', option);
      wait(STEP);
      return view().trip !== null;
    });
    if (isWanted(answers)) return start(ids, seed, vehicles);
  }
  throw new Error('No such passenger');
}

const pickUp = (game, id = 'a') => {
  const { match, view, go, wait } = game;
  go(id, spots[view().passengers[0].spot]);
  match.quote(id, 0);
  wait(STEP);
  expect(view(id).trip).not.toBeNull();
};
const isEasy = (answers) => answers[0];

describe('the places at the kerb', () => {
  it('are clear of trees, stalls, posts, zebras and lanes, all along both sides', () => {
    const { layout, crossings, kerbs, road } = map;
    const things = [...layout.trees, ...layout.stalls, ...layout.lamps, ...layout.hedges];
    for (const spot of spots) {
      for (const { x, z } of things) {
        expect(Math.hypot(x - spot.x, z - spot.z)).toBeGreaterThan(0.6);
      }
    }
    for (const spot of mainSpots) {
      for (const crossing of crossings) {
        expect(Math.abs(crossing - spot.distance)).toBeGreaterThan(4);
      }
      const isInMouth = kerbs.openings[spot.side].some(
        ({ from, to }) => spot.distance > from && spot.distance < to
      );
      expect(isInMouth).toBe(false);
    }
    for (const side of ['west', 'east']) {
      const distances = mainSpots
        .filter((spot) => spot.side === side)
        .map((s) => s.distance);
      expect(Math.min(...distances)).toBeLessThan(road.start + 100);
      expect(Math.max(...distances)).toBeGreaterThan(road.end - 100);
    }
    expect(spots.some(({ name }) => name === 'Vaishali')).toBe(true);
  });
});

describe('the smaller roads around the main road', () => {
  const others = spots.filter(({ road }) => road !== MAIN_ROAD);

  it('have places on both sides of each one, on the footpath and beside the tar', () => {
    expect(new Set(others.map(({ road }) => road)).size).toBe(map.network.routes.length);
    for (const { x, z, yaw } of others) {
      expect(map.network.getRouteGround(x, z)).toBe('footpath');
      // One step ahead is the road, because they face it.
      const [aheadX, aheadZ] = [x - Math.sin(yaw), z - Math.cos(yaw)];
      expect(map.network.getRouteGround(aheadX, aheadZ)).toBe('tar');
    }
  });

  it('are as far away as the way along the roads, in both directions', () => {
    for (const one of others.filter((_, i) => i % 9 === 0)) {
      for (const other of mainSpots.filter((_, i) => i % 25 === 0)) {
        const metres = getTripMetres(one, other);
        expect(metres).toBeGreaterThan(Math.hypot(one.x - other.x, one.z - other.z) - 12);
        expect(metres).toBeLessThan(900);
        expect(getTripMetres(other, one)).toBeCloseTo(metres);
      }
    }
  });

  it('have some of the passengers, and some want to go there', () => {
    const people = Array.from({ length: 40 }, (_, seed) => {
      const { match } = start(['a'], seed + 1);
      return match.getView('a').passengers;
    }).flat();
    const share = people.filter(({ spot }) => spots[spot].road !== MAIN_ROAD).length;
    expect(share).toBeGreaterThan(15);
    expect(share).toBeLessThan(50);
  });
});

describe('the passengers', () => {
  it('are the same for the same seed, and two more than the players', () => {
    const [one, same, other] = [
      start(['a', 'b', 'c'], 3),
      start(['a', 'b', 'c'], 3),
      start(['a'], 4)
    ];
    expect(one.view().passengers).toEqual(same.view().passengers);
    expect(one.view().passengers).toHaveLength(3 + PASSENGERS.extraWaiting);
    expect(other.view().passengers).toHaveLength(1 + PASSENGERS.extraWaiting);
  });

  it('are about as near to everybody at the start', () => {
    const slots = findStartSlots(map, ROOM.maxPlayers);
    for (let seed = 1; seed < 20; seed++) {
      const { view } = start(['a', 'b', 'c', 'd', 'e', 'f'], seed);
      const nearest = slots.map((slot) =>
        Math.min(
          ...view().passengers.map(({ spot }) =>
            Math.hypot(spots[spot].x - slot.x, spots[spot].z - slot.z)
          )
        )
      );
      expect(Math.max(...nearest) - Math.min(...nearest)).toBeLessThan(15);
      expect(Math.max(...nearest)).toBeLessThan(
        PASSENGERS.firstFrom + PASSENGERS.firstStretch + 20
      );
    }
  });

  it('do not begin at the same places in every match', () => {
    for (const ids of [['a'], ['a', 'b'], ['a', 'b', 'c', 'd']]) {
      const firstSpots = Array.from(
        { length: 40 },
        (_, seed) => start(ids, seed + 1).view().passengers[0].spot
      );
      expect(new Set(firstSpots).size).toBeGreaterThan(8);
    }
  });

  it('are replaced somewhere else after one gets in', () => {
    const game = startWith(isEasy);
    const [first] = game.view().passengers;
    pickUp(game);
    expect(game.view().passengers).toHaveLength(PASSENGERS.extraWaiting);
    game.wait(PASSENGERS.returnDelay + 0.5);
    const { passengers } = game.view();
    expect(passengers).toHaveLength(1 + PASSENGERS.extraWaiting);
    expect(passengers.map(({ id }) => id)).not.toContain(first.id);
    const gap = getTripMetres(spots[passengers.at(-1).spot], spots[first.spot]);
    expect(gap).toBeGreaterThan(20);
  });
});

describe('the patience of a passenger', () => {
  const { shortest, longest, comingReach, warning } = PASSENGERS.patience;
  const isThere = ({ view }, id) =>
    view().passengers.some((passenger) => passenger.id === id);

  it('ends when nobody comes, after a warning, and somebody else waits then', () => {
    const game = start();
    const before = game.view().passengers.map(({ id }) => id);
    expect(game.view().passengers.some(({ isLeavingSoon }) => isLeavingSoon)).toBe(false);
    game.wait(shortest - 1);
    for (const id of before) expect(isThere(game, id)).toBe(true);
    let hasWarned = false;
    for (let time = 0; time < longest - shortest + 2; time++) {
      game.wait(1);
      hasWarned ||= game.view().passengers.some(({ isLeavingSoon }) => isLeavingSoon);
    }
    expect(hasWarned).toBe(true);
    for (const id of before) {
      expect(isThere(game, id)).toBe(false);
      expect(game.view().walkedOff).toContain(id);
    }
    game.wait(warning);
    expect(game.view().passengers).toHaveLength(1 + PASSENGERS.extraWaiting);
  });

  it('is not what a passenger leaves for whom somebody picks up', () => {
    const game = startWith(isEasy);
    pickUp(game);
    expect(game.view().walkedOff).toEqual([]);
  });

  it('lasts while a free driver is nearly there, but not for somebody who has lost them', () => {
    const game = start(['a', 'b', 'c']);
    const [{ id, spot }] = game.view().passengers;
    const { x, z } = spots[spot];
    game.go('a', { x: x + comingReach - 5, z });
    game.wait(longest + 5);
    expect(isThere(game, id)).toBe(true);
    // Beside them without a word, so the talk runs out.
    game.go('a', spots[spot]);
    game.wait(FARES.quoteTime + longest + 1);
    expect(isThere(game, id)).toBe(false);
  });
});

describe('the horn', () => {
  const { cost, free, pause, reach } = HONKING;
  const beside = (place, metres) => ({ x: place.x + metres, z: place.z });
  // Sounds the horn of a driver, and lets enough time go by for the next one.
  const honk = (game, id, times = 1) => {
    for (let i = 0; i < times; i++) {
      game.match.honk(id);
      game.wait(pause + STEP);
    }
  };
  const getMood = (game, id = 'a') => game.view(id).trip?.mood ?? null;

  it('annoys the passenger of a rival who is near, and tells both', () => {
    const game = startWith(isEasy, ['a', 'b']);
    pickUp(game);
    const place = game.places.get('a');
    game.places.set('b', beside(place, reach + 2));
    game.wait(STEP);
    honk(game, 'b');
    expect(getMood(game)).toBe(100);
    game.places.set('b', beside(place, reach - 2));
    game.wait(STEP);
    honk(game, 'b');
    expect(getMood(game)).toBe(100 - cost.rival);
    expect(game.getTypes('a')).toContain('honkedAt');
    expect(game.getTypes('b')).toContain('honkHit');
    // Twice at once is heard as one.
    game.match.honk('b');
    game.match.honk('b');
    game.wait(pause + STEP);
    expect(getMood(game)).toBe(100 - 2 * cost.rival);
  });

  it('annoys the own passenger only when it does not stop', () => {
    const game = startWith(isEasy);
    pickUp(game);
    honk(game, 'a', free);
    expect(getMood(game)).toBe(100);
    honk(game, 'a', 2);
    expect(getMood(game)).toBe(100 - 2 * cost.own);
    expect(game.getTypes('a')).toContain('ownHorn');
    game.wait(HONKING.window);
    const calm = getMood(game);
    honk(game, 'a');
    expect(getMood(game)).toBe(calm);
  });

  it('drives a passenger out in the end, and everybody else hears whose horn it was', () => {
    const game = startWith(isEasy, ['a', 'b', 'c']);
    pickUp(game);
    game.places.set('b', beside(game.places.get('a'), 3));
    game.wait(STEP);
    honk(game, 'b', Math.ceil(100 / cost.rival));
    expect(game.view('a').trip).toBeNull();
    expect(game.events).toContainEqual({
      to: 'a',
      type: 'cancelled',
      reason: 'rivalHorn',
      name: 'b'
    });
    const news = game.events.filter(({ type }) => type === 'news');
    expect(news.map(({ to, name, by }) => [to, name, by])).toEqual([
      ['b', 'a', 'b'],
      ['c', 'a', 'b']
    ]);
  });

  it('spares the passengers of the own team', () => {
    const game = startWith(isEasy, ['a', 'b', 'c'], ['auto', 'auto', 'bike']);
    pickUp(game);
    for (const id of ['b', 'c']) game.places.set(id, beside(game.places.get('a'), 3));
    game.wait(STEP);
    honk(game, 'b');
    expect(getMood(game)).toBe(100);
    honk(game, 'c');
    expect(getMood(game)).toBe(100 - cost.rival);
  });
});

describe('the news and the awards', () => {
  it('tell the others, but not the driver, who ran somebody over', () => {
    const game = start(['a', 'b', 'c']);
    game.match.knockDown('a');
    game.wait(STEP);
    const news = game.events.filter(({ type }) => type === 'news');
    expect(news.map(({ to, news: what }) => [to, what])).toEqual([
      ['b', 'ranOver'],
      ['c', 'ranOver']
    ]);
  });

  it('give everybody in a room one award at the end, and nobody alone', () => {
    const game = start(['a', 'b', 'c']);
    for (let i = 0; i < 3; i++) game.match.crash('a', 1);
    game.match.knockDown('b');
    expect(game.view()).not.toHaveProperty('awards');
    game.wait(WHOLE_MATCH + 1);
    expect(game.view('b').awards).toEqual([
      { id: 'a', award: 'crashes', count: 3 },
      { id: 'b', award: 'ranOver', count: 1 },
      { id: 'c', award: 'noTrips', count: 0 }
    ]);
    const alone = start();
    alone.wait(WHOLE_MATCH + 1);
    expect(alone.view()).not.toHaveProperty('awards');
  });
});

describe('a duel between two', () => {
  const PAIR = ['a', 'b'];

  it('has one passenger at a time, and only in the mode for money', () => {
    const game = startWith(isEasy, PAIR);
    expect(game.view().passengers).toHaveLength(DUEL.waiting);
    pickUp(game);
    expect(game.view().passengers).toHaveLength(0);
    game.wait(PASSENGERS.returnDelay + 20);
    expect(game.view().passengers).toHaveLength(DUEL.waiting);
    const teams = start(PAIR, 3, ['auto', 'bike']);
    expect(teams.view().passengers).toHaveLength(2 + PASSENGERS.extraWaiting);
  });

  it('lets the next one wait about as far from both', () => {
    for (let seed = 1; seed < 25; seed++) {
      const { match, places, view, go, wait } = start(PAIR, seed);
      const [{ id, spot }] = view().passengers;
      const isAway = (other) => getTripMetres(spots[spot], other) > 150;
      const far = mainSpots.filter(isAway);
      go('a', spots[spot]);
      match.quote('a', 0);
      wait(STEP);
      if (view().trip === null) continue;
      places.set('b', far[(seed * 37) % far.length]);
      wait(PASSENGERS.returnDelay + 0.5);
      const [next] = view().passengers;
      expect(next.id).not.toBe(id);
      const [toA, toB] = PAIR.map((one) =>
        getTripMetres(places.get(one), spots[next.spot])
      );
      // Some stretches have no place at the kerb, and then it is one of the fairest that there are.
      const ends = PAIR.map((one) => places.get(one));
      const gaps = spots
        .filter((one) =>
          ends.every(
            ({ x, z }) => Math.hypot(one.x - x, one.z - z) >= PASSENGERS.rickshawRoom
          )
        )
        .map((one) => Math.abs(getTripMetres(ends[0], one) - getTripMetres(ends[1], one)))
        .sort((one, other) => one - other);
      const most = Math.max(DUEL.fairGap, gaps[DUEL.fewest - 1]);
      expect(Math.abs(toA - toB)).toBeLessThanOrEqual(most + 0.01);
    }
  });

  it('sends another one if somebody has lost the only passenger', () => {
    const { view, go, wait } = start(PAIR);
    go('a', spots[view().passengers[0].spot]);
    wait(FARES.quoteTime + PASSENGERS.returnDelay + 0.5);
    expect(view().passengers.map(({ isLost }) => isLost)).toEqual([true, false]);
    wait(20);
    expect(view().passengers).toHaveLength(2);
  });

  it('has shorter trips, and one from every place', () => {
    const { shortest, longest } = DUEL.trip;
    for (const from of spots) {
      const inReach = spots.filter((to) => {
        const metres = getTripMetres(from, to);
        return metres >= shortest && metres <= longest;
      });
      expect(inReach.length).toBeGreaterThan(0);
    }
    for (let seed = 1; seed < 20; seed++) {
      const { view, go } = start(PAIR, seed);
      go('a', spots[view().passengers[0].spot]);
      expect(view().offer.metres).toBeGreaterThanOrEqual(shortest);
      expect(view().offer.metres).toBeLessThanOrEqual(longest);
    }
  });

  it('goes back to the usual number of passengers when one of them leaves', () => {
    const { match, places, view, wait, events } = start(PAIR);
    match.leave('b');
    places.delete('b');
    match.leave('nobody');
    wait(3 * PASSENGERS.returnDelay + 1);
    expect(events).toEqual([{ to: null, type: 'left', name: 'b' }]);
    expect(view().passengers).toHaveLength(1 + PASSENGERS.extraWaiting);
  });
});

describe('a driver who has lost the connection', () => {
  it('is not waited for by a passenger whom nobody else can win', () => {
    const { match, places, view, go, wait } = start(['a', 'b']);
    const [first] = view().passengers;
    places.delete('b');
    wait(ROOM.awayTime + 1);
    go('a', spots[first.spot], 1 + FARES.quoteTime + 1);
    const isWaiting = () => view().passengers.some(({ id }) => id === first.id);
    expect(isWaiting()).toBe(false);
    wait(3 * PASSENGERS.returnDelay + 1);
    expect(view().passengers).toHaveLength(1 + PASSENGERS.extraWaiting);
    // Back again, with everything as before.
    places.set('b', NOWHERE);
    wait(1);
    expect(match.getView('b').players).toHaveLength(2);
  });

  it('keeps the passenger on board, who calms down only in a moving vehicle', () => {
    const { match, places, view, go, wait } = startWith(isEasy);
    go('a', spots[view().passengers[0].spot]);
    match.quote('a', 0);
    wait(STEP);
    match.crash('a', 1);
    const { mood } = view().trip;
    places.delete('a');
    wait(8);
    expect(view().trip.mood).toBe(mood);
  });
});

describe('open bargaining', () => {
  // Both stand beside the first passenger, and `a` has asked for the quote numbered `option`.
  function meet(ids = ['a', 'b'], option = 1, isWanted = isEasy) {
    const game = startWith(isWanted, ids);
    const spot = spots[game.view().passengers[0].spot];
    for (const id of ids) game.places.set(id, spot);
    game.wait(0.8);
    game.match.quote('a', option);
    game.wait(STEP);
    return game;
  }

  it('shows everybody the lowest price, and lets the other one go lower', () => {
    const { match, view, wait } = meet();
    const { amount } = view('a').offer.bargain;
    expect(amount).toBe(view('a').offer.quotes[1]);
    expect(view('a').offer.bargain).toMatchObject({ isLeading: true, isOwnTurn: false });
    const { bargain } = view('b').offer;
    expect(bargain).toMatchObject({ amount, leader: 'a', isOwnTurn: true });
    match.quote('b', 'lower');
    wait(STEP);
    expect(view('a').offer.bargain).toMatchObject({
      amount: bargain.bids.lower,
      leader: 'b',
      isOwnTurn: true
    });
    expect(bargain.bids.drop).toBeLessThan(bargain.bids.lower);
  });

  it('is won by the last one left, for their price', () => {
    // Somebody who agrees to the first price also agrees to the lower one.
    const { match, view, wait, getTypes } = meet(['a', 'b'], 1, (answers) => answers[1]);
    match.quote('b', 'lower');
    wait(STEP);
    const { amount } = view('a').offer.bargain;
    match.quote('a', 'giveUp');
    wait(STEP);
    expect(view('b').trip).toMatchObject({ amount });
    expect(view('a').offer).toBeNull();
    expect(getTypes('a')).toEqual(['gaveUp']);
    expect(getTypes('b')).toEqual(['pickedUp']);
    expect(view('a').players.find(({ id }) => id === 'a').refused).toBe(1);
  });

  it('takes silence for giving up', () => {
    const { view, wait } = meet(['a', 'b'], 0);
    wait(BARGAIN.turnTime + 0.3);
    expect(view('a').trip).not.toBeNull();
    expect(view('b').offer).toBeNull();
  });

  it('stops at the lowest price of all, and whoever gets there first wins', () => {
    const { match, view, wait, getTypes } = meet(['a', 'b'], 0);
    const [fair] = view('a').offer.quotes;
    match.quote('b', 'drop');
    wait(STEP);
    match.quote('a', 'drop');
    wait(2 * STEP);
    expect(view('a').trip.amount).toBe(Math.round(fair * BARGAIN.floor));
    expect(getTypes('b')).toEqual(['undercut']);
  });

  it('still leaves the last word to the passenger', () => {
    const isStingy = ([first, second]) => first && !second;
    const { match, view, wait } = meet(['a', 'b'], 3, isStingy);
    match.quote('b', 'giveUp');
    wait(STEP);
    expect(view('a').trip).toBeNull();
    expect(view('a').offer).toMatchObject({ most: 2, hasQuoted: false });
    expect(view('a').offer.bargain).toBeUndefined();
  });

  it('goes round between three, and asks again when the cheapest one drives off', () => {
    const { match, view, go, wait } = meet(['a', 'b', 'c']);
    match.quote('c', 'lower');
    expect(view('a').offer.bargain.leader).toBe('a');
    match.quote('b', 'lower');
    expect(view('c').offer.bargain).toMatchObject({ leader: 'b', isOwnTurn: true });
    match.quote('c', 'giveUp');
    expect(view('a').offer.bargain.isOwnTurn).toBe(true);
    go('b', NOWHERE, STEP);
    expect(view('a').offer.bargain).toBeUndefined();
    expect(view('a').offer.hasQuoted).toBe(false);
    match.quote('a', 0);
    wait(STEP);
    expect(view('a').trip).not.toBeNull();
  });

  it('waits a moment for a free driver who is nearly there, and for nobody else', () => {
    const game = startWith(isEasy, ['a', 'b']);
    const spot = spots[game.view().passengers[0].spot];
    game.go('a', spot);
    game.places.set('b', { x: spot.x + BARGAIN.comingReach - 5, z: spot.z });
    game.match.quote('a', 0);
    game.wait(1);
    expect(game.view('a').trip).toBeNull();
    game.places.set('b', NOWHERE);
    game.wait(STEP);
    expect(game.view('a').trip).not.toBeNull();
  });

  it('ignores nonsense, and is not for teams', () => {
    const { match, view } = meet();
    const { amount } = view('b').offer.bargain;
    for (const bad of ['', 'constructor', 'LOWER', 0, null, ['lower']])
      match.quote('b', bad);
    expect(view('b').offer.bargain).toMatchObject({ amount, isOwnTurn: true });
    const teams = startWith(isEasy, ['a', 'b'], ['auto', 'bike']);
    const spot = spots[teams.view().passengers[0].spot];
    for (const id of ['a', 'b']) teams.places.set(id, spot);
    teams.wait(0.8);
    teams.match.quote('a', 1);
    teams.wait(STEP);
    expect(teams.view('b').offer.bargain).toBeUndefined();
  });
});

describe('talking about the fare', () => {
  it('starts only when the rickshaw stands still beside somebody', () => {
    const { places, match, view, go } = start();
    const spot = spots[view().passengers[0].spot];
    for (let i = 0; i < 20; i++) {
      places.set('a', { x: spot.x, z: spot.z + (i % 2) });
      match.update(STEP, places);
    }
    expect(view().offer).toBeNull();
    go('a', spot);
    expect(view().offer.quotes).toHaveLength(4);
    const { metres, quotes } = view().offer;
    expect(metres).toBeGreaterThanOrEqual(PASSENGERS.trip.shortest);
    const fare = FARES.base + (metres / FARES.metresPerKilometre) * FARES.perKilometre;
    // The metres on show are rounded, so the price can be a rupee off.
    expect(Math.abs(quotes[0] - fare)).toBeLessThanOrEqual(1);
  });

  it('loses a passenger for good when the time runs out, and they walk off', () => {
    const { view, go, wait, getTypes } = start();
    const [{ id, spot }] = view().passengers;
    go('a', spots[spot]);
    wait(FARES.quoteTime);
    expect(view()).toMatchObject({ trip: null, offer: null });
    expect(view().passengers.map((passenger) => passenger.id)).not.toContain(id);
    expect(view().players[0].refused).toBe(1);
    expect(getTypes('a')).toEqual(['tooSlow']);
  });

  it('leaves a passenger to the others when the time of one driver runs out', () => {
    const { match, view, go, wait } = startWith(isEasy, ['a', 'b']);
    const [{ spot }] = view().passengers;
    go('a', spots[spot]);
    wait(FARES.quoteTime);
    // Driving off and coming back does not help.
    go('a', NOWHERE);
    go('a', spots[spot]);
    expect(view('a').offer).toBeNull();
    expect(view('a').passengers[0].isLost).toBe(true);
    expect(view('b').passengers[0].isLost).toBe(false);
    go('b', spots[spot]);
    match.quote('b', 0);
    wait(STEP);
    expect(view('b').trip).not.toBeNull();
  });

  it('starts again for a driver who drove off in time and comes back', () => {
    const { view, go } = start();
    const [{ spot }] = view().passengers;
    go('a', spots[spot]);
    go('a', NOWHERE);
    go('a', spots[spot]);
    expect(view().offer).not.toBeNull();
    expect(view().players[0].refused).toBe(1);
  });

  it('allows one lower quote after a refusal, then the passenger leaves', () => {
    const game = startWith(([, second, third]) => !second && !third);
    const { match, view, go, wait, getTypes } = game;
    const [{ id, spot }] = view().passengers;
    go('a', spots[spot]);
    match.quote('a', 2);
    wait(STEP);
    expect(view().offer).toMatchObject({ most: 1, round: 2 });
    // Not lower, so it does not count.
    match.quote('a', 3);
    match.quote('a', 2);
    wait(STEP);
    expect(view().offer.hasQuoted).toBe(false);
    match.quote('a', 1);
    wait(STEP);
    expect(view().passengers.map((passenger) => passenger.id)).not.toContain(id);
    expect(getTypes('a')).toEqual(['tooHigh', 'walkedOff']);
  });

  it('considers the lower of two quotes first, whoever was quicker', () => {
    const game = startWith(
      ([first, second]) => first && second,
      ['a', 'b'],
      ['auto', 'bike']
    );
    const { match, view, places, go, wait, getTypes } = game;
    const spot = spots[view().passengers[0].spot];
    places.set('b', spot);
    go('a', spot);
    match.quote('a', 1);
    wait(1);
    // The other one still has time.
    expect(view('a').trip).toBeNull();
    expect(view('b').offer.hasQuoted).toBe(false);
    match.quote('b', 0);
    wait(STEP);
    expect(view('b').trip).not.toBeNull();
    expect(view('a').trip).toBeNull();
    expect(getTypes('a')).toContain('undercut');
  });

  it('does not wait for ever for somebody who says nothing', () => {
    const { match, view, places, go, wait } = startWith(isEasy, ['a', 'b']);
    const spot = spots[view().passengers[0].spot];
    places.set('b', spot);
    go('a', spot);
    match.quote('a', 0);
    wait(FARES.quoteTime);
    expect(view('a').trip).not.toBeNull();
  });

  it('ignores nonsense', () => {
    const { match, view, go, wait } = start();
    go('a', spots[view().passengers[0].spot]);
    for (const bad of [-1, 4, 0.5, '0', null, {}, [0], 'length']) match.quote('a', bad);
    match.quote('nobody', 0);
    wait(STEP);
    expect(view().offer.hasQuoted).toBe(false);
  });
});

describe('a trip', () => {
  it('pays at the marked place, once the rickshaw has stopped there', () => {
    const game = startWith(isEasy);
    pickUp(game);
    const { to, amount } = game.view().trip;
    game.go('a', { x: spots[to].x, z: spots[to].z - 30 }, 2);
    expect(game.view().trip).not.toBeNull();
    game.go('a', spots[to]);
    expect(game.view().trip).toBeNull();
    const [player] = game.view().players;
    expect(player).toMatchObject({ trips: 1, money: amount + PASSENGERS.tip.amount });
  });

  it('brings a tip only from a passenger who is still happy', () => {
    const drive = (crashes) => {
      const game = startWith(isEasy);
      pickUp(game);
      for (let i = 0; i < crashes; i++) game.match.crash('a', 0);
      const { to, amount, mood } = game.view().trip;
      game.go('a', spots[to]);
      return { mood, tip: game.view().players[0].money - amount };
    };
    const [happy, grumpy] = [drive(1), drive(2)];
    expect(happy.mood).toBeGreaterThan(PASSENGERS.tip.above);
    expect(happy.tip).toBe(PASSENGERS.tip.amount);
    expect(grumpy.mood).toBeLessThanOrEqual(PASSENGERS.tip.above);
    expect(grumpy.tip).toBe(0);
  });

  // The rickshaw stands in this pothole, as the server sees it.
  const enter = (game, index) => game.go('a', map.potholes[index], STEP);

  it('is cancelled without pay when potholes have used up the mood', () => {
    const game = startWith(isEasy);
    const { match, view } = game;
    pickUp(game);
    enter(game, 1);
    // Three wheels in one hole.
    for (let i = 0; i < 3; i++) match.hitPothole('a', 1);
    expect(view().players[0].potholes).toBe(1);
    const [least, most] = PASSENGERS.mood.pothole.cost;
    expect(view().trip.mood).toBeGreaterThanOrEqual(100 - most);
    expect(view().trip.mood).toBeLessThanOrEqual(100 - least + 1);
    let hits = 1;
    for (let index = 2; view().trip; index++, hits++) {
      enter(game, index);
      match.hitPothole('a', index);
    }
    game.wait(STEP);
    expect(hits).toBeGreaterThan(3);
    expect(hits).toBeLessThanOrEqual(Math.ceil(100 / least));
    expect(view().players[0]).toMatchObject({ money: 0, trips: 0, potholes: hits });
    expect(game.events.at(-1)).toMatchObject({ type: 'cancelled', reason: 'potholes' });
  });

  it('adds up different things that go wrong, until the passenger has had enough', () => {
    const game = startWith(isEasy);
    pickUp(game);
    enter(game, 1);
    game.match.hitPothole('a', 1);
    const { mood } = game.view().trip;
    game.match.crash('a', 1);
    expect(game.view().trip.mood).toBe(mood - PASSENGERS.mood.crash[1]);
    game.match.crash('a', 1);
    expect(game.view().trip).not.toBeNull();
    game.match.crash('a', 1);
    expect(game.view().trip).toBeNull();
    game.wait(STEP);
    expect(game.events.at(-1)).toMatchObject({ type: 'cancelled', reason: 'crash' });
  });

  it('is cancelled when it takes far too long', () => {
    const game = startWith(isEasy);
    pickUp(game);
    game.wait(30);
    expect(game.view().trip).not.toBeNull();
    game.wait(120);
    expect(game.view().trip).toBeNull();
    expect(game.events.some(({ reason }) => reason === 'late')).toBe(true);
  });

  it('does not count potholes that are far away or do not exist', () => {
    const game = start();
    enter(game, 0);
    for (const bad of [40, -1, 1e9, 'x', null, 0.5]) game.match.hitPothole('a', bad);
    expect(game.view().players[0].potholes).toBe(0);
    game.match.hitPothole('a', 0);
    expect(game.view().players[0].potholes).toBe(1);
  });

  it('believes only a few potholes in a short time', () => {
    const game = start();
    map.potholes.forEach((_, i) => {
      game.places.set('a', map.potholes[i]);
      game.match.update(0.01, game.places);
      game.match.hitPothole('a', i);
    });
    expect(game.view().players[0].potholes).toBe(PASSENGERS.potholes.mostInLimitTime);
  });

  it('is cancelled at once when the driver runs somebody over', () => {
    const game = startWith(isEasy);
    game.match.knockDown('a');
    pickUp(game);
    game.match.knockDown('a');
    expect(game.view().trip).toBeNull();
    game.wait(STEP);
    expect(game.events.at(-1).reason).toBe('knockdown');
    expect(game.view().players[0].money).toBe(0);
  });

  it('is cancelled when the bike of the driver goes over', () => {
    const game = startWith(isEasy);
    pickUp(game);
    game.match.fall('a');
    expect(game.view().trip).toBeNull();
    game.wait(STEP);
    expect(game.events.at(-1).reason).toBe('fall');
    expect(game.view().players[0].money).toBe(0);
  });

  it('keeps a passenger who falls off a bike in the last part of the way', () => {
    const { nearlyThere } = PASSENGERS;
    for (const [share, isKept] of [
      [nearlyThere + 0.15, false],
      [nearlyThere - 0.1, true]
    ]) {
      const game = startWith(isEasy);
      const from = spots[game.view().passengers[0].spot];
      pickUp(game);
      const goal = spots[game.view().trip.to];
      const metres = getTripMetres(from, goal);
      const awayFrom = (spot) => Math.abs(getTripMetres(spot, goal) - metres * share);
      const [place] = [...spots].sort((one, other) => awayFrom(one) - awayFrom(other));
      game.go('a', place, STEP);
      game.match.fall('a');
      expect(game.view().trip !== null).toBe(isKept);
      game.wait(STEP);
      expect(game.getTypes('a').at(-1)).toBe(isKept ? 'backOn' : 'cancelled');
    }
  });

  it('goes on while the driver has lost the connection, and is gone when he leaves', () => {
    const game = startWith(isEasy, ['a', 'b']);
    pickUp(game);
    game.places.delete('a');
    game.wait(5);
    expect(game.view('a').trip).not.toBeNull();
    game.match.leave('a');
    game.wait(1);
    expect(game.view('a').trip).toBeNull();
    expect(game.view('b').players.map(({ id }) => id)).toEqual(['b']);
  });
});

describe('the clock', () => {
  it('only counts once the engines run', () => {
    const game = start();
    game.wait(IGNITION.length);
    expect(game.view().timeLeft).toBeCloseTo(MATCH.length, 1);
    game.wait(10);
    expect(game.view().timeLeft).toBeCloseTo(MATCH.length - 10, 1);
  });
});

describe('the end of a match', () => {
  it('announces the last minute, when fares are higher', () => {
    const game = start();
    game.wait(WHOLE_MATCH - MATCH.rushLength - 1);
    expect(game.getTypes('a')).toEqual([]);
    game.wait(2);
    expect(game.getTypes('a')).toEqual(['rushHour']);
    game.go('a', spots[game.view().passengers[0].spot]);
    const { metres, quotes } = game.view().offer;
    const usual = 30 + (metres / FARES.metresPerKilometre) * 20;
    expect(quotes[0]).toBe(Math.round(usual * 1.5));
  });

  it('pays nothing for a passenger who is still on board, and nothing happens after it', () => {
    const game = startWith(isEasy);
    game.wait(WHOLE_MATCH - 10);
    // Whoever is first now may be another one, so any that accepts will do.
    for (const { spot } of game.view().passengers) {
      game.go('a', spots[spot]);
      game.match.quote('a', 0);
      game.wait(STEP);
      if (game.view().trip) break;
    }
    const { to } = game.view().trip;
    game.wait(10);
    expect(game.match.isOver()).toBe(true);
    game.go('a', spots[to]);
    expect(game.view()).toMatchObject({ isOver: true, timeLeft: 0, trip: null });
    expect(game.view().players[0].money).toBe(0);
  });
});

describe('a match of autos against bikes', () => {
  const startTeams = (vehicles = ['auto', 'bike']) =>
    startWith(isEasy, ['a', 'b'], vehicles);

  it('knows the teams, which the usual match does not have', () => {
    const { teams, players } = startTeams().view();
    expect(teams.auto.target).toBe(TEAMS.perMember.auto);
    expect(teams.bike.target).toBe(TEAMS.perMember.bike);
    expect(players[0].vehicle).toBe('auto');
    const usual = start(['a', 'b']).view();
    expect(usual).not.toHaveProperty('teams');
    expect(JSON.stringify(usual.players[0])).not.toMatch(/vehicle/);
  });

  it('ends for everybody when a team is at its target', () => {
    const usual = TEAMS.perMember.bike;
    TEAMS.perMember.bike = 1;
    try {
      const game = startTeams(['bike', 'auto']);
      pickUp(game);
      expect(game.getTypes('b')).toEqual(['teamClose']);
      game.go('a', spots[game.view().trip.to]);
      const { isOver, timeLeft, teams } = game.view('b');
      expect(isOver).toBe(true);
      expect(timeLeft).toBeGreaterThan(MATCH.length / 2);
      expect(teams.result).toEqual({ winner: 'bike', reason: 'target' });
      expect(game.view().players[0].money).toBeGreaterThan(0);
    } finally {
      TEAMS.perMember.bike = usual;
    }
  });

  it('is decided when the time is up or a team is gone', () => {
    const late = startTeams();
    late.wait(WHOLE_MATCH + 1);
    expect(late.view().teams.result).toEqual({ winner: null, reason: 'time' });
    const alone = startTeams();
    alone.wait(1);
    alone.match.leave('b');
    expect(alone.match.isOver()).toBe(true);
    expect(alone.view().teams.result).toEqual({ winner: 'auto', reason: 'gone' });
  });

  it('annoys a passenger with smoke, who gets off at the fourth cloud', () => {
    const game = startTeams();
    game.match.smoke('a', 'b');
    pickUp(game);
    game.match.smoke('a', 'b');
    expect(game.view().trip.mood).toBe(100 - PASSENGERS.mood.smoke);
    for (let i = 0; i < 2; i++) game.match.smoke('a', 'b');
    expect(game.view().trip).not.toBeNull();
    game.match.smoke('a', 'b');
    expect(game.view().trip).toBeNull();
    game.match.smoke('nobody', 'b');
    game.wait(STEP);
    const smoked = game.events.filter(({ type }) => type === 'smoked');
    expect(smoked.map(({ mood }) => mood)).toEqual([null, 70, 40, 10, 0]);
    const toOther = game.getTypes('b').filter((type) => type !== 'news');
    expect(toOther).toEqual(Array(5).fill('smokeHit'));
    expect(game.events).toContainEqual(
      expect.objectContaining({ to: 'a', reason: 'smoke' })
    );
    expect(game.events.at(-1)).toEqual({
      to: 'b',
      type: 'news',
      news: 'smoke',
      name: 'a',
      by: null
    });
  });

  it('counts the gutka of an auto, and fills it up at a paan stall', () => {
    const game = startTeams();
    expect(game.view('a').spits).toBe(GUTKA.spits);
    expect(game.view('b')).not.toHaveProperty('spits');
    for (let i = 0; i < GUTKA.spits; i++) expect(game.match.spit('a')).toBe(true);
    expect(game.match.spit('a')).toBe(false);
    game.wait(5);
    expect(game.view('a').spits).toBe(0);
    game.go('a', map.paanStalls[0]);
    game.wait(2);
    expect(game.view('a').spits).toBe(GUTKA.spits);
    expect(game.getTypes('a')).toContain('refilled');
  });

  it('never runs out of gutka without teams', () => {
    const game = start(['a', 'b']);
    for (let i = 0; i < 9; i++) expect(game.match.spit('a')).toBe(true);
    expect(game.view('a')).not.toHaveProperty('spits');
  });

  it('annoys the passenger of a bike with gutka, who gets off after enough of it', () => {
    const game = startTeams(['bike', 'auto']);
    pickUp(game);
    game.match.spitAt('a', 'b');
    expect(game.view().trip.mood).toBe(100 - PASSENGERS.mood.gutka);
    for (let i = 0; i < 3; i++) game.match.spitAt('a', 'b');
    expect(game.view().trip).toBeNull();
    game.wait(STEP);
    expect(game.getTypes('b').filter((type) => type !== 'news')).toEqual(
      Array(4).fill('spitHit')
    );
    expect(game.events).toContainEqual(
      expect.objectContaining({ to: 'a', reason: 'gutka' })
    );
  });
});

describe('finding the pothole under a wheel', () => {
  it('names the nearest one, or none', () => {
    const { x, z } = map.potholes[12];
    expect(findPothole(map.potholes, { x: x + 0.2, z })).toBe(12);
    expect(findPothole(map.potholes, NOWHERE)).toBeNull();
  });
});
