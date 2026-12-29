import { describe, expect, it } from 'vitest';
import { createSuspension } from '../client/rickshaw/suspension.js';
import { BIKE, LYING_BIKE, PHYSICS, RICKSHAW } from '../shared/config.js';

const lyingAt = (x, z) => ({ x, z, direction: { x: 1, z: 0 } });
// A hole around z = 0 with sloping ends.
const holeAt =
  (middle, halfWidth = 0.35, depth = 0.12) =>
  (x, z) =>
    Math.abs(x - middle) < halfWidth
      ? depth * Math.min(1, Math.max(0, (0.6 - Math.abs(z)) / 0.2))
      : 0;

// Drives north from z = 5 and records how the rickshaw moves. `slows` lets every hit take its share of the speed.
function driveOver({
  people = [],
  getHoleDepth,
  speed = 8,
  seconds = 6,
  vehicle = RICKSHAW,
  slows = false
}) {
  const start = speed;
  const hits = [];
  const suspension = createSuspension(
    { getHoleDepth, onHit: (hit) => hits.push(hit) },
    vehicle
  );
  const poses = [];
  let z = 5;
  for (let time = 0; time < seconds; time += PHYSICS.timestep) {
    const state = { x: 0, y: 0, z, yaw: 0, speed, steer: 0, tilt: 0 };
    suspension.update(state, people, PHYSICS.timestep);
    poses.push(suspension.read(1));
    // Each hit costs speed, so the rear wheels arrive slower than the front one.
    z -= speed * PHYSICS.timestep;
    if (slows) speed = hits.reduce((left, hit) => left * (1 - hit.speedLost), start);
  }
  const all = (key) => poses.map((pose) => pose[key]);
  return {
    hits,
    highest: Math.max(...all('lift')),
    noseUp: Math.max(...all('pitch')),
    noseDown: Math.min(...all('pitch')),
    furthestRoll: Math.max(...all('roll').map(Math.abs)),
    last: poses.at(-1)
  };
}

function expectAtRest({ lift, pitch, roll, wheels }) {
  for (const value of [lift, pitch, roll, ...Object.values(wheels)]) {
    expect(value).toBeCloseTo(0, 3);
  }
}

describe('suspension', () => {
  it('stands still on a level road', () => {
    const { hits, highest, last } = driveOver({});
    expect(highest).toBeCloseTo(0);
    expect(hits).toHaveLength(0);
    expectAtRest(last);
  });

  it('bounces out of a pothole and settles again', () => {
    const { noseUp, last, hits } = driveOver({
      getHoleDepth: holeAt(0),
      speed: RICKSHAW.maxSpeed
    });
    expect(noseUp).toBeGreaterThan(0.05);
    expect(hits).toHaveLength(1);
    expect(hits[0].speedLost).toBeGreaterThan(0.02);
    expectAtRest(last);
  });

  it('is thrown about more at speed than when creeping', () => {
    const slow = driveOver({ getHoleDepth: holeAt(0), speed: 2 });
    const fast = driveOver({ getHoleDepth: holeAt(0), speed: RICKSHAW.maxSpeed });
    expect(fast.noseUp).toBeGreaterThan(slow.noseUp * 1.5);
    expect(fast.hits[0].speedLost).toBeGreaterThan(slow.hits[0].speedLost * 2);
  });

  it('rocks and is pulled to the side of the wheel that hits', () => {
    const right = driveOver({ getHoleDepth: holeAt(0.55), speed: 12 });
    const left = driveOver({ getHoleDepth: holeAt(-0.55), speed: 12 });
    expect(right.furthestRoll).toBeGreaterThan(0.05);
    expect(right.hits[0].turn).toBeLessThan(0);
    expect(left.hits[0].turn).toBeGreaterThan(0);
  });

  it('never throws it over or high into the air', () => {
    for (const speed of [4, 8, 11, RICKSHAW.maxSpeed]) {
      for (const middle of [0, 0.3, 0.55]) {
        const result = driveOver({ getHoleDepth: holeAt(middle, 0.7, 0.15), speed });
        expect(result.highest).toBeLessThan(0.25);
        expect(result.furthestRoll).toBeLessThan(0.3);
        expect(result.noseUp).toBeLessThan(0.3);
      }
    }
  });

  it('dips its nose when braking', () => {
    const suspension = createSuspension();
    let speed = RICKSHAW.maxSpeed;
    for (let i = 0; i < 20; i++) {
      speed -= RICKSHAW.braking * PHYSICS.timestep;
      const state = { x: 0, y: 0, z: 0, yaw: 0, speed, steer: 0, tilt: 0 };
      suspension.update(state, [], PHYSICS.timestep);
    }
    expect(suspension.read(1).pitch).toBeLessThan(-0.01);
  });
});

describe('coming down after a turn on two wheels', () => {
  it('dips the side that lands a little, and settles again', () => {
    const suspension = createSuspension();
    const state = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, steer: 0 };
    // Leaning to the right, so the left wheel is up.
    for (const tilt of [0.03, 0.02, 0.01, 0]) {
      suspension.update({ ...state, tilt }, [], PHYSICS.timestep);
    }
    let furthest = 0;
    for (let i = 0; i < 180; i++) {
      suspension.update({ ...state, tilt: 0 }, [], PHYSICS.timestep);
      furthest = Math.max(furthest, suspension.read(1).roll);
    }
    expect(furthest).toBeGreaterThan(0.005);
    expect(furthest).toBeLessThan(0.06);
    expect(suspension.read(1).roll).toBeCloseTo(0, 3);
  });
});

describe('driving over someone lying on the road', () => {
  it('lifts the front, then the back, and settles again', () => {
    const { highest, noseUp, noseDown, last, hits } = driveOver({
      people: [lyingAt(0, 0)]
    });
    expect(highest).toBeGreaterThan(0.05);
    expect(noseUp).toBeGreaterThan(0.04);
    expect(noseDown).toBeLessThan(-0.04);
    expect(hits).toHaveLength(3);
    expectAtRest(last);
  });

  it('rocks to one side when only one back wheel goes over them', () => {
    const { furthestRoll } = driveOver({ people: [lyingAt(1.2, 0)] });
    expect(furthestRoll).toBeGreaterThan(0.08);
  });

  it('is felt at full speed too', () => {
    const { hits } = driveOver({ people: [lyingAt(0, 0)], speed: RICKSHAW.maxSpeed });
    expect(hits).toHaveLength(3);
  });

  it('does nothing when passing beside them', () => {
    expect(driveOver({ people: [lyingAt(3, 0)] }).hits).toHaveLength(0);
  });
});

describe('driving over a bike lying on the road', () => {
  const bikeAt = (x, yaw = Math.PI / 2) => ({
    x,
    z: 0,
    yaw,
    halfWidth: LYING_BIKE.halfWidth,
    halfLength: BIKE.halfLength,
    isBike: true
  });
  const getSpeedLeft = (hits) =>
    hits.reduce((left, { speedLost }) => left * (1 - speedLost), 1);

  it.each([
    ['auto', RICKSHAW, 3],
    ['bike', BIKE, 2]
  ])('lifts each wheel of an %s once and costs clear speed', (name, vehicle, wheels) => {
    for (const speed of [LYING_BIKE.leastClosing, 8, vehicle.maxSpeed]) {
      const { hits, highest, last } = driveOver({ people: [bikeAt(0)], speed, vehicle });
      expect(new Set(hits.map(({ wheel }) => wheel)).size).toBe(wheels);
      expect(hits).toHaveLength(wheels);
      expect(hits.every(({ isBike, isPothole }) => isBike && !isPothole)).toBe(true);
      expect(getSpeedLeft(hits)).toBeGreaterThan(0.6);
      expect(getSpeedLeft(hits)).toBeLessThan(0.75);
      expect(highest).toBeGreaterThan(0.08);
      expectAtRest(last);
    }
  });

  it('is rougher than somebody lying there', () => {
    const [bike, person] = [bikeAt(0), lyingAt(0, 0)].map((lying) =>
      driveOver({ people: [lying] })
    );
    expect(bike.highest).toBeGreaterThan(person.highest * 1.3);
    expect(bike.noseUp).toBeGreaterThan(person.noseUp * 1.3);
    expect(getSpeedLeft(bike.hits)).toBeLessThan(getSpeedLeft(person.hits));
    expect(person.hits.some(({ isBike }) => isBike)).toBe(false);
  });

  it('rocks an auto that only has one side on it', () => {
    const { hits, furthestRoll } = driveOver({ people: [bikeAt(0.9, 0)] });
    expect(hits.map(({ wheel }) => wheel)).toEqual(['rearRight']);
    expect(furthestRoll).toBeGreaterThan(0.1);
  });

  it('never throws anybody over or high into the air', () => {
    for (const vehicle of [RICKSHAW, BIKE])
      for (const speed of [4, 6, 8, 11, vehicle.maxSpeed])
        for (const x of [0, 0.3, 0.6, 0.9, 1.2])
          for (const yaw of [0, 0.4, 0.8, 1.2, Math.PI / 2]) {
            const result = driveOver({
              people: [bikeAt(x, yaw)],
              speed,
              vehicle,
              slows: true
            });
            expect(result.highest).toBeLessThan(0.4);
            expect(result.furthestRoll).toBeLessThan(0.4);
            expect(result.noseUp).toBeLessThan(0.35);
            expect(result.noseDown).toBeGreaterThan(-0.4);
          }
  });
});
