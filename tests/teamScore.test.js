import { describe, expect, it } from 'vitest';
import { createTeamScore } from '../shared/match/teamScore.js';

// Teams of so many autos and bikes, with a driver for each who can be given money and trips.
function start(autoCount, bikeCount) {
  const create = (vehicle, count) =>
    Array.from({ length: count }, (_, i) => ({
      id: `${vehicle}${i}`,
      vehicle,
      money: 0,
      trips: 0
    }));
  const drivers = [...create('auto', autoCount), ...create('bike', bikeCount)];
  const score = createTeamScore(drivers);
  const give = (id, money, trips) =>
    Object.assign(
      drivers.find((driver) => driver.id === id),
      { money, trips }
    );
  const leave = (id) => {
    const [gone] = drivers.splice(
      drivers.findIndex((driver) => driver.id === id),
      1
    );
    score.leave(gone);
  };
  const update = (isTimeOver = false) => score.update(drivers, isTimeOver);
  return { score, give, leave, update, view: () => score.getView() };
}

describe('the targets of the teams', () => {
  it('grow with their members', () => {
    const { view } = start(2, 3);
    expect(view().auto).toMatchObject({ done: 0, target: 1000 });
    expect(view().bike).toMatchObject({ done: 0, target: 15 });
  });

  it('count the money of autos and the trips of bikes', () => {
    const { give, update, view } = start(2, 2);
    give('auto0', 120, 1);
    give('auto1', 80, 1);
    give('bike0', 300, 3);
    update();
    expect(view().auto.done).toBe(200);
    expect(view().bike.done).toBe(3);
    expect(view().result).toBeNull();
  });

  it('end the match for the first team that gets there', () => {
    const { score, give, update, view } = start(1, 1);
    give('auto0', 499, 4);
    update();
    expect(score.isOver()).toBe(false);
    give('auto0', 500, 5);
    update();
    expect(view().result).toEqual({ winner: 'auto', reason: 'target' });
    // Nothing changes that any more.
    give('bike0', 0, 40);
    update(true);
    expect(view().result.winner).toBe('auto');
    expect(view().bike.done).toBe(0);
  });

  it('let the higher share win if both get there together, and then nobody', () => {
    const higher = start(1, 1);
    higher.give('auto0', 510, 5);
    higher.give('bike0', 0, 6);
    higher.update();
    expect(higher.view().result).toEqual({ winner: 'bike', reason: 'target' });
    const equal = start(1, 1);
    equal.give('auto0', 500, 5);
    equal.give('bike0', 0, 5);
    equal.update();
    expect(equal.view().result).toEqual({ winner: null, reason: 'target' });
  });

  it('let the closest team win when the time is up', () => {
    const { give, update, view } = start(1, 2);
    give('auto0', 260, 3);
    give('bike0', 0, 4);
    expect(update(true)).toEqual([]);
    expect(view().result).toEqual({ winner: 'auto', reason: 'time' });
    const equal = start(1, 2);
    equal.give('auto0', 250, 2);
    equal.give('bike0', 90, 5);
    equal.update(true);
    expect(equal.view().result).toEqual({ winner: null, reason: 'time' });
  });

  it('say once that a team is close', () => {
    const { give, update } = start(1, 1);
    expect(update()).toEqual([]);
    give('auto0', 420, 4);
    give('bike0', 0, 4);
    expect(update()).toEqual(['auto', 'bike']);
    expect(update()).toEqual([]);
  });
});

describe('somebody who leaves for good', () => {
  it('takes their part of the target along, but not what they earned', () => {
    const { give, leave, update, view } = start(2, 2);
    give('auto0', 150, 2);
    update();
    leave('auto0');
    update();
    expect(view().auto).toEqual({
      done: 150,
      target: 500,
      share: 0.3,
      gone: { money: 150, trips: 2 }
    });
  });

  it('never wins the match for their team by that', () => {
    const { score, give, leave, update, view } = start(2, 3);
    give('auto0', 700, 7);
    give('bike0', 0, 9);
    update();
    leave('auto0');
    leave('bike0');
    update();
    expect(score.isOver()).toBe(false);
    expect(view().auto.target).toBe(701);
    expect(view().bike.target).toBe(10);
    give('bike1', 40, 1);
    update();
    expect(view().result).toEqual({ winner: 'bike', reason: 'target' });
  });

  it('ends the match when they were the last of their team', () => {
    const { score, give, leave, update, view } = start(2, 2);
    give('auto0', 900, 9);
    update();
    leave('auto1');
    expect(score.isOver()).toBe(false);
    leave('auto0');
    expect(view().result).toEqual({ winner: 'bike', reason: 'gone' });
    expect(view().auto.target).toBe(901);
  });
});
