import { describe, expect, it } from 'vitest';
import { createRivalBumps } from '../client/world/rivals/rivalBumps.js';
import { createDriver } from '../server/driver.js';
import { letShove } from '../server/lyingBikes.js';
import { BIKE, LYING_BIKE } from '../shared/config.js';
import {
  getLyingFootprint,
  getShove,
  judgeDriveOver,
  packShove,
  readShove
} from '../shared/lyingBike.js';
import { packPlace } from '../shared/moves.js';
import { getPushOut } from '../shared/street/footprint.js';
import { drivePages } from './playerPages.js';

const { leastClosing, fallClosing, shove: SHOVE } = LYING_BIKE;

// Lets the first player keep going at about `speed`.
const holdSpeed =
  (speed) =>
  (time, [{ driving }]) => ({
    throttle: driving.getState().speed < speed ? 0.6 : 0,
    steer: 0
  });

// Lets a player drive north into a bike that lies across the road, `delay` steps of line apart.
async function driveInto(vehicle, speed, { seconds = 1.5, delay = 4, drive } = {}) {
  const { pages, states } = await drivePages(
    [
      { place: { x: 0, z: 0, yaw: 0 }, speed, vehicle, drive },
      {
        place: { x: 0, z: -8, yaw: Math.PI / 2 },
        speed: 0,
        vehicle: 'bike',
        isDown: true
      }
    ],
    { seconds, delay }
  );
  const [driver, owner] = pages;
  return { driver, owner, driverState: states[0], bikeState: states[1] };
}

describe('a bike that lies on the road', () => {
  it('lies beside its wheels, on the side that it fell to', () => {
    const { across, halfWidth } = LYING_BIKE;
    const right = getLyingFootprint({ x: 2, z: 5, yaw: 0 }, 1);
    expect(right).toMatchObject({ x: 2 + across, z: 5, halfWidth });
    expect(getLyingFootprint({ x: 2, z: 5, yaw: 0 }, -1).x).toBe(2 - across);
  });

  it('stops the slow, lets the fast climb over it and throws only bikes', () => {
    expect(judgeDriveOver(leastClosing - 0.1, 'auto')).toBe('stop');
    expect(judgeDriveOver(leastClosing, 'bike')).toBe('over');
    expect(judgeDriveOver(fallClosing, 'bike')).toBe('fall');
    expect(judgeDriveOver(20, 'auto')).toBe('over');
  });

  it('is shoved the way that the other one drives, and turns if it is hit beside its middle', () => {
    const footprint = getLyingFootprint({ x: 0, z: 0, yaw: Math.PI / 2 }, 1);
    const push = (vehicle, x) =>
      getShove({ x: 0, z: -10 }, vehicle, { x, z: footprint.z }, footprint);
    expect(push('auto', footprint.x).push.z).toBeLessThan(push('bike', 0).push.z);
    expect(push('auto', footprint.x).turn).toBeCloseTo(0);
    expect(push('auto', footprint.x + 0.8).turn).toBeGreaterThan(0);
    expect(push('auto', footprint.x - 0.8).turn).toBeLessThan(0);
  });

  it('believes no message that is nonsense, and cuts down one that is too strong', () => {
    const shove = { push: { x: 1, z: -2 }, turn: 0.5 };
    expect(readShove(packShove(shove))).toEqual(shove);
    for (const nonsense of [null, [], [1, 2], [1, 2, 'x'], [1, 2, NaN], {}])
      expect(readShove(nonsense)).toBeNull();
    const { push, turn } = readShove([90000, 0, -90000]);
    expect(push.x).toBeCloseTo(SHOVE.most);
    expect(turn).toBe(-SHOVE.mostTurn);
  });
});

describe('players who drive over it', () => {
  it('bump over it in an auto, slower, and shove it on for both', async () => {
    const { driver, owner, driverState, bikeState } = await driveInto('auto', 12);
    expect(driverState.z).toBeLessThan(-10);
    expect(driver.highest).toBeGreaterThan(0.05);
    expect(driverState.speed).toBeLessThan(10);
    expect(driver.shoves).toBe(1);
    expect(owner.shoved).toBe(1);
    expect(bikeState.z).toBeLessThan(-8.1);
    // Its player is not punished again.
    expect(owner.falls).toBe(1);
    expect(driver.felt).toEqual([]);
  });

  it('are held up by it when they are slow', async () => {
    for (const vehicle of ['auto', 'bike']) {
      const { driver, driverState, bikeState } = await driveInto(vehicle, 3.5, {
        seconds: 2.8,
        drive: holdSpeed(3)
      });
      expect(driverState.z, vehicle).toBeGreaterThan(bikeState.z + 0.8);
      expect(driver.falls, vehicle).toBe(0);
      expect(driver.highest, vehicle).toBeLessThan(0.03);
    }
  });

  it('go over themselves on a fast bike, but not on a slower one', async () => {
    const fast = await driveInto('bike', 14);
    expect(fast.driver.falls).toBe(1);
    expect(fast.owner.falls).toBe(1);
    const slow = await driveInto('bike', 7, { drive: holdSpeed(7) });
    expect(slow.driver.falls).toBe(0);
    expect(slow.driverState.z).toBeLessThan(-9);
  });

  it('do not stand in it when it gets up', async () => {
    // The auto brakes to a stop right on top of it.
    const { driverState, bikeState, owner } = await driveInto('auto', 9, {
      seconds: BIKE.fall.downTime,
      drive: (time, [{ driving }]) => ({
        throttle: 0,
        brake: driving.getState().z < -6.5 ? 1 : 0,
        steer: 0
      })
    });
    expect(owner.falls).toBe(1);
    expect(getPushOut(bikeState, driverState)?.depth ?? 0).toBeLessThan(0.05);
  });
});

describe('what the server believes of it', () => {
  // The two parts of a player at { x, z }, as MatchRoom.js has them.
  const getParts = (id, vehicle, z) => {
    const driver = createDriver(null, vehicle, 0);
    return { id, driver, player: { vehicle, ...packPlace({ x: 0, z, yaw: 0 }) } };
  };
  const shove = packShove({ push: { x: 0, z: -2 }, turn: 0 });

  it('only a shove of a bike that lies there, by somebody who is near', () => {
    const [auto, bike, far] = [
      getParts('a', 'auto', 0),
      getParts('b', 'bike', -2),
      getParts('c', 'auto', 60)
    ];
    expect(letShove(auto, bike, shove, 10)).toBeNull();
    bike.driver.fellAt = 10;
    expect(letShove(auto, bike, shove, 11)).toEqual(shove);
    expect(letShove(far, bike, shove, 11)).toBeNull();
    expect(letShove(auto, bike, 'far away', 11)).toBeNull();
    expect(letShove(auto, bike, shove, 14)).toBeNull();
  });

  it('only so many in a short time', () => {
    const [auto, bike] = [getParts('a', 'auto', 0), getParts('b', 'bike', -2)];
    bike.driver.fellAt = 0;
    const heard = Array.from({ length: 20 }, () => letShove(auto, bike, shove, 1));
    expect(heard.filter(Boolean)).toHaveLength(LYING_BIKE.claims.mostInLimitTime);
  });
});

describe('a rival who drives over something, as the others see it', () => {
  // Drives a rival past { x } of a lying bike, and returns the highest lift, pitch and roll that is drawn.
  function drivePast(vehicle, x, speed = 9) {
    const bumps = createRivalBumps(vehicle);
    const lying = { x, z: 0, yaw: Math.PI / 2, halfWidth: 0.5, halfLength: 0.95 };
    const most = { lift: 0, pitch: 0, roll: 0 };
    let bump = null;
    for (let z = 10; z > -40; z -= speed / 30) {
      bump = bumps.update(
        { x: 0, z, yaw: 0, speed },
        [{ ...lying, isBike: true }],
        1 / 30
      );
      for (const axis of Object.keys(most))
        most[axis] = Math.max(most[axis], Math.abs(bump?.[axis] ?? 0));
    }
    return { ...most, atEnd: bump };
  }

  it('goes up and down with its nose, and is at rest again later', () => {
    for (const vehicle of ['auto', 'bike']) {
      const { lift, pitch, atEnd } = drivePast(vehicle, 0);
      expect(lift, vehicle).toBeGreaterThan(0.15);
      expect(lift, vehicle).toBeLessThan(0.45);
      expect(pitch, vehicle).toBeGreaterThan(0.12);
      expect(atEnd).toBeNull();
    }
  });

  it('does not climb one that stops it', () => {
    expect(drivePast('auto', 0, 3).lift).toBe(0);
  });

  it('leans over with only one side on it, and stays flat beside it', () => {
    const { roll } = drivePast('auto', 1.1);
    expect(roll).toBeGreaterThan(0.15);
    expect(roll).toBeLessThan(0.45);
    expect(drivePast('auto', 2.5).lift).toBeLessThan(0.01);
  });
});
