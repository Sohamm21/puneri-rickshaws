import { describe, expect, it } from 'vitest';
import { FARES, MATCH, PASSENGER_KINDS, PASSENGERS } from '../shared/config.js';
import {
  acceptsQuote,
  getDemand,
  getFare,
  getQuotes,
  getTip
} from '../shared/match/fares.js';
import { rankPlayers } from '../shared/match/ranking.js';
import {
  createTrip,
  payTrip,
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

describe('a trip', () => {
  const create = () =>
    createTrip({ id: 1, kind: 'kaku', to: 3 }, { amount: 100, metres: 300 });

  it('earns a tip if it was quick and smooth', () => {
    const trip = create();
    updateTrip(trip, 30);
    expect(payTrip(trip)).toEqual({ amount: 100, tip: 25 });
    shakePassenger(trip);
    expect(payTrip(trip).tip).toBe(18);
    expect(getTip(100, { mood: 50, isLate: false })).toBe(0);
    expect(getTip(100, { mood: 20, isLate: false })).toBe(0);
  });

  it('pays the fare but no tip when it is late, and the mood goes down', () => {
    const trip = create();
    updateTrip(trip, 60);
    expect(trip.mood).toBeLessThan(100);
    expect(payTrip(trip)).toEqual({ amount: 100, tip: 0 });
  });

  it('is worse after a hard crash than after a light one, and never below nothing', () => {
    const [light, hard] = [create(), create()];
    scarePassenger(light, 0);
    scarePassenger(hard, 1);
    expect(hard.mood).toBeLessThan(light.mood);
    for (let i = 0; i < 9; i++) scarePassenger(hard, 5);
    expect(hard.mood).toBe(0);
  });

  it('is over at the third pothole', () => {
    const trip = create();
    expect([1, 2, 3].map(() => shakePassenger(trip))).toEqual([false, false, true]);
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
