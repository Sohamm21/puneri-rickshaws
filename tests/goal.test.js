import { describe, expect, it } from 'vitest';
import { describeGoalRace, describeGoalResult } from '../client/ui/goalLines.js';
import { summarizeResult } from '../client/ui/resultSummary.js';
import { GOAL, IGNITION } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { createGoalScore, drawGoal } from '../shared/match/goal.js';
import { findKerbSpots } from '../shared/match/kerbSpots.js';
import { createMatch } from '../shared/match/match.js';
import { createRandom } from '../shared/random.js';

const map = loadMap();
const spots = findKerbSpots(map);
const STEP = 0.1;
const NOWHERE = { x: 5000, z: 5000 };

// A match of one driver with this goal, who can be put anywhere.
function start(goal, seed = 7) {
  const match = createMatch(map, { seed, players: [{ id: 'a', name: 'A' }], goal });
  const events = [];
  const stay = (place, seconds) => {
    for (let time = 0; time < seconds - STEP / 2; time += STEP)
      match.update(STEP, new Map([['a', place]]));
    events.push(...match.takeEvents());
  };
  return { match, events, stay, view: () => match.getView('a') };
}

// Brings passengers to their places until `count` of them have paid, or no more come.
function drive({ match, stay, view }, count) {
  for (let tries = 0; tries < 40 && view().players[0].trips < count; tries++) {
    if (view().isOver) return;
    const waiting = view().passengers.find(({ isLost }) => !isLost);
    if (waiting) {
      stay(spots[waiting.spot], 0.8);
      match.quote('a', 0);
      stay(spots[waiting.spot], 0.3);
    }
    if (view().trip) stay(spots[view().trip.to], 0.8);
    stay(NOWHERE, 3);
  }
}

describe('the random goal', () => {
  it('differs from match to match and stays within reach', () => {
    const random = createRandom(3);
    const goals = Array.from({ length: 300 }, () => drawGoal(random, 'auto'));
    expect(new Set(goals.map(({ kind }) => kind))).toEqual(new Set(['money', 'trips']));
    expect(new Set(goals.map(({ target }) => target)).size).toBeGreaterThan(20);
    for (const { kind, target, length } of goals) {
      expect(GOAL.minutes).toContain(length / 60);
      expect(target % GOAL.steps[kind]).toBe(0);
      const usual = (GOAL.perMinute[kind].auto * length) / 60;
      expect(Math.abs(target - usual)).toBeLessThanOrEqual(usual * 0.15 + 5);
    }
  });

  it('asks more of the faster bike', () => {
    const draw = (vehicle) => drawGoal(() => 0.4, vehicle).target;
    expect(draw('bike')).toBeGreaterThan(draw('auto'));
  });

  it('ends the match once it is reached', () => {
    const one = start({ kind: 'trips', target: 2, length: 300 });
    drive(one, 2);
    expect(one.view()).toMatchObject({ isOver: true, goal: { done: 2, target: 2 } });
    expect(one.view().timeLeft).toBeGreaterThan(0);
    const types = one.events.map(({ type }) => type);
    expect(types[0]).toBe('goalSet');
    expect(types.filter((type) => type === 'goalClose')).toHaveLength(1);
  });

  it('is missed when its own clock runs out', () => {
    const one = start({ kind: 'money', target: 400, length: 180 });
    one.stay(NOWHERE, 180 + IGNITION.length - 1);
    expect(one.view().isOver).toBe(false);
    one.stay(NOWHERE, 1.2);
    expect(one.view()).toMatchObject({ isOver: true, goal: { done: 0 } });
  });

  it('says who is behind, but not before anybody could have been paid', () => {
    const score = createGoalScore({ kind: 'money', target: 300, length: 180 });
    const race = (timeLeft) => describeGoalRace(score.getView(timeLeft));
    expect(race(180 - GOAL.firstTrip).isBehind).toBe(false);
    expect(race(60)).toMatchObject({ isBehind: true, missing: '₹300 to go' });
    score.update({ money: 250, trips: 2 });
    expect(race(60)).toMatchObject({ isBehind: false, missing: '₹50 to go' });
    expect(race(0).pace).toBe(1);
  });

  it('is what the result is about', () => {
    const goal = { kind: 'trips', target: 4, done: 4, length: 240 };
    const reached = describeGoalResult(goal, 41.2);
    expect(reached).toMatchObject({ isReached: true, reason: '4 trips with 0:42 left' });
    const missed = describeGoalResult({ ...goal, done: 1 }, 0);
    expect(missed).toMatchObject({ isReached: false, reason: '1 of 4 trips' });
    const me = { id: 'me', name: 'A', money: 90, trips: 1, rank: 1 };
    expect(summarizeResult([me], null, 'me', missed)).toMatchObject({
      title: 'Target missed',
      outcome: missed.reason
    });
  });
});
