import { describe, expect, it } from 'vitest';
import { FARES, IGNITION, MATCH, PASSENGERS, ROOM, TEAMS } from '../shared/config.js';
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
      const { match, view, go, wait } = start(ids, seed);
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
      start(['a', 'b'], 3),
      start(['a', 'b'], 3),
      start(['a'], 4)
    ];
    expect(one.view().passengers).toEqual(same.view().passengers);
    expect(one.view().passengers).toHaveLength(2 + PASSENGERS.extraWaiting);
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
      expect(Math.max(...nearest)).toBeLessThan(80);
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
    expect(quotes[0]).toBe(
      Math.round(FARES.base + (metres / FARES.metresPerKilometre) * FARES.perKilometre)
    );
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
    const game = startWith(([first, second]) => first && second, ['a', 'b']);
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
    expect(getTypes('a')).toEqual(['undercut']);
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
    expect(player).toMatchObject({ trips: 1, money: amount });
  });

  // The rickshaw stands in this pothole, as the server sees it.
  const enter = (game, index) => game.go('a', map.potholes[index], STEP);

  it('is cancelled at the third pothole that is hit hard, without pay', () => {
    const game = startWith(isEasy);
    const { match, view } = game;
    pickUp(game);
    enter(game, 1);
    // Three wheels in one hole.
    for (let i = 0; i < 3; i++) match.hitPothole('a', 1);
    expect(view().trip.potholes).toBe(1);
    enter(game, 5);
    match.hitPothole('a', 5);
    expect(view().trip.potholes).toBe(2);
    enter(game, 9);
    match.hitPothole('a', 9);
    game.wait(STEP);
    expect(view().trip).toBeNull();
    expect(view().players[0]).toMatchObject({ money: 0, trips: 0, potholes: 3 });
    expect(game.events.at(-1)).toMatchObject({ type: 'cancelled', reason: 'potholes' });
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

  it('annoys a passenger with smoke, who gets off at the third cloud', () => {
    const game = startTeams();
    game.match.smoke('a', 'b');
    pickUp(game);
    game.match.smoke('a', 'b');
    expect(game.view().trip.mood).toBe(100 - PASSENGERS.smoke.mood);
    game.match.smoke('a', 'b');
    expect(game.view().trip).not.toBeNull();
    game.match.smoke('a', 'b');
    expect(game.view().trip).toBeNull();
    game.match.smoke('nobody', 'b');
    game.wait(STEP);
    const smoked = game.events.filter(({ type }) => type === 'smoked');
    expect(smoked.map(({ left }) => left)).toEqual([null, 2, 1, 0]);
    expect(game.getTypes('b')).toEqual(Array(4).fill('smokeHit'));
    expect(game.events.at(-1)).toMatchObject({ to: 'a', reason: 'smoke' });
  });
});

describe('finding the pothole under a wheel', () => {
  it('names the nearest one, or none', () => {
    const { x, z } = map.potholes[12];
    expect(findPothole(map.potholes, { x: x + 0.2, z })).toBe(12);
    expect(findPothole(map.potholes, NOWHERE)).toBeNull();
  });
});
