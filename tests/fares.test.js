import { describe, expect, it } from 'vitest';
import { BARGAIN, FARES, MATCH, PASSENGER_KINDS, PASSENGERS } from '../shared/config.js';
import {
  acceptsQuote,
  acceptsShare,
  getDemand,
  getFare,
  getQuotes
} from '../shared/match/fares.js';
import { rankPlayers } from '../shared/match/ranking.js';
import {
  createTrip,
  scarePassenger,
  shakePassenger,
  updateTrip
} from '../shared/match/trip.js';
import { createRandom } from '../shared/random.js';

const kilometre = FARES.metresPerKilometre;

describe('the fare', () => {
  it('is the base and a rate for each kilometre, times the demand', () => {
    expect(getFare(2 * kilometre)).toBeCloseTo(70);
    expect(getFare(2 * kilometre, 1.3)).toBeCloseTo(91);
    expect(getQuotes(2 * kilometre, 1)).toEqual([70, 88, 105, 140]);
  });

  it('is between 70 and 120 rupees for the usual trips', () => {
    const { shortest, longest } = PASSENGERS.trip;
    expect(getFare(shortest)).toBeGreaterThan(70);
    expect(getFare(longest)).toBeLessThan(120);
  });

  it('is half as much again in the last minute', () => {
    expect(getDemand(MATCH.rushLength + 1)).toBe(1);
    expect(getDemand(MATCH.rushLength)).toBe(1.5);
    expect(getQuotes(2 * kilometre, getDemand(10))[0]).toBe(105);
  });
});

describe('the chance that a quote is accepted', () => {
  const expected = {
    kaku: [0.95, 0.4, 0.1, 0],
    office: [0.95, 0.9, 0.75, 0.45],
    tourist: [0.95, 0.9, 0.85, 0.65]
  };

  it.each(Object.keys(PASSENGER_KINDS))('is right for a %s', (kind) => {
    const random = createRandom(5);
    const people = Array.from({ length: 20000 }, random);
    expected[kind].forEach((chance, option) => {
      const accepted = people.filter((stinginess) =>
        acceptsQuote(kind, stinginess, option)
      );
      expect(accepted.length / people.length).toBeCloseTo(chance, 1);
      if (chance === 0) expect(accepted).toHaveLength(0);
    });
  });
});

describe('a price between two quotes', () => {
  it('is accepted as often as the quotes beside it, and by everybody at the lowest', () => {
    for (const kind of Object.keys(PASSENGER_KINDS)) {
      expect(acceptsShare(kind, 0.999, BARGAIN.floor)).toBe(true);
      for (let stinginess = 0; stinginess < 1; stinginess += 0.07) {
        FARES.quotes.forEach((share, option) => {
          const accepts = acceptsQuote(kind, stinginess, option);
          expect(acceptsShare(kind, stinginess, share)).toBe(accepts);
        });
      }
    }
    // Halfway between 95 and 40 in a hundred.
    expect(acceptsShare('kaku', 0.66, 1.125)).toBe(true);
    expect(acceptsShare('kaku', 0.69, 1.125)).toBe(false);
  });
});

describe('a trip', () => {
  const create = () =>
    createTrip({ id: 1, kind: 'kaku', to: 3 }, { amount: 100, metres: 300 });

  it('lowers the mood when it is late, and not before', () => {
    const trip = create();
    updateTrip(trip, 30);
    expect(trip.mood).toBe(100);
    updateTrip(trip, 30);
    expect(trip.mood).toBeLessThan(100);
  });

  it('lets the mood recover slowly when nothing goes wrong, but only on the move', () => {
    const { calm } = PASSENGERS.mood;
    const trip = create();
    scarePassenger(trip, 0);
    const { mood } = trip;
    const drive = (seconds, isMoving) => {
      for (let time = 0; time < seconds - 0.05; time += 0.1)
        updateTrip(trip, 0.1, isMoving);
    };
    drive(calm.after);
    expect(trip.mood).toBeCloseTo(mood, 0);
    drive(3, false);
    expect(trip.mood).toBeCloseTo(mood, 0);
    drive(4);
    expect(trip.mood).toBeCloseTo(mood + 4 * calm.rate, 0);
    // The next trouble stops it again.
    scarePassenger(trip, 0);
    const after = trip.mood;
    drive(calm.after - 0.5);
    expect(trip.mood).toBeCloseTo(after, 0);
  });

  it('never makes anybody happier than happy', () => {
    const trip = create();
    updateTrip(trip, 10);
    expect(trip.mood).toBe(100);
  });

  it('is worse after a hard crash than after a light one, and never below nothing', () => {
    const [light, hard] = [create(), create()];
    scarePassenger(light, 0);
    scarePassenger(hard, 1);
    expect(hard.mood).toBeLessThan(light.mood);
    for (let i = 0; i < 9; i++) scarePassenger(hard, 5);
    expect(hard.mood).toBe(0);
  });

  it('is over once deep potholes have used up the mood, and later with shallow ones', () => {
    const [shallow, deep] = PASSENGERS.mood.pothole.depth;
    const countHits = (depth) => {
      const trip = create();
      let hits = 1;
      while (!shakePassenger(trip, depth)) hits++;
      return hits;
    };
    expect(countHits(deep)).toBe(4);
    expect(countHits(shallow)).toBe(9);
    expect(countHits(1)).toBe(countHits(deep));
  });
});

describe('the ranking', () => {
  it('goes by money, then by trips, and lets equals share a place', () => {
    const ranked = rankPlayers([
      { id: 'a', money: 90, trips: 1 },
      { id: 'b', money: 200, trips: 2 },
      { id: 'c', money: 90, trips: 2 },
      { id: 'd', money: 90, trips: 1 }
    ]);
    expect(ranked.map(({ id, rank }) => id + rank)).toEqual(['b1', 'c2', 'a3', 'd3']);
  });
});
