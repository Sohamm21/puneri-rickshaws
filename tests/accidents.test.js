import { Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { createAccidents } from '../client/world/traffic/accidents.js';
import { createTrafficContact } from '../client/world/traffic/trafficContact.js';
import { ACCIDENT, PHYSICS, STREET, TRAFFIC } from '../shared/config.js';
import { loadWholeRoad } from './wholeRoad.js';
import { getPushOut } from '../shared/street/footprint.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const dt = PHYSICS.timestep;
const PLACE = 220;
const GO = { throttle: 1, steer: 0 };
const WAIT = { throttle: 0, steer: 0 };
const BRAKE = { throttle: 0, brake: 1, steer: 0 };
const { road } = loadWholeRoad();

// A stretch of road with a rickshaw at PLACE, turned by `turn`, and the chosen vehicles.
async function createScene({ turn = 0, offset = 0 } = {}) {
  const world = await createPhysicsWorld();
  const traffic = createTraffic(road);
  const spawn = road.at(PLACE, offset);
  const driving = createDriving(world, { ...spawn, yaw: spawn.yaw + turn });
  const onKnock = vi.fn();
  const accidents = createAccidents(
    { world, traffic, road, surfaceHeightAt: () => 0, getGroundHeight: () => 0 },
    onKnock
  );
  const impacts = [];
  const contact = createTrafficContact(traffic, driving, (vehicle, impact, away) => {
    impacts.push({ vehicle, impact, before: driving.getState() });
    accidents.add(vehicle, impact, away, driving.getState());
  });
  let state = driving.getState();

  function run(seconds, input = WAIT, check = () => {}) {
    for (let i = 0; i < seconds / dt; i++) {
      driving.update(typeof input === 'function' ? input() : input, dt);
      traffic.update(dt, { rickshaws: [state], obstacles: accidents.getObstacles() });
      world.step();
      contact(dt);
      state = driving.getState();
      accidents.update(state, dt);
      accidents.updateRiders(dt);
      check(state);
    }
  }

  // Leaves only one vehicle, `ahead` metres in front of the rickshaw.
  function keepOnly(kind, ahead, speed, more = {}) {
    const vehicle = traffic.vehicles.find((one) => one.kind === kind && !one.isWrongWay);
    traffic.vehicles.splice(0, traffic.vehicles.length, vehicle);
    Object.assign(vehicle, {
      isAway: false,
      distance: PLACE + ahead,
      offset,
      wantedOffset: offset,
      homeOffset: offset,
      speed,
      velocity: speed,
      cruiseSpeed: Math.max(speed, 0.01),
      ...more
    });
    return vehicle;
  }
  return { world, traffic, driving, accidents, impacts, onKnock, run, keepOnly };
}

const getDistance = (from, to) => Math.hypot(from.x - to.x, from.z - to.z);

describe('an accident with the traffic', () => {
  let scene;
  afterEach(() => scene.world.free());

  it('does not happen when the rickshaw only nudges a scooter', async () => {
    scene = await createScene();
    const scooter = scene.keepOnly('scooter', 3, 1);
    scene.run(2.5, GO, () => {
      if (scene.driving.getState().speed > 2.5) scene.driving.loseSpeed(0.9);
    });
    expect(scene.impacts).toHaveLength(0);
    expect(scooter.isAway).toBe(false);
    expect(scooter.crash).toBeNull();
  });

  it.each([
    ['from behind', 0, 6],
    ['standing still', 0, 0],
    ['at an angle', 0.5, 0]
  ])('knocks down a scooter and its riders, hit %s', async (name, turn, speed) => {
    const from = turn ? 3 : 0;
    scene = await createScene({ turn, offset: from });
    const start = scene.driving.getState();
    const ahead = turn ? 9 : 20;
    const offset = from - Math.tan(turn) * ahead;
    const scooter = scene.keepOnly('scooter', ahead, speed, { offset });
    let hitAt = null;
    let highest = 0;
    let fastestTurn = 0;
    let lastYaw = start.yaw;
    // The driver brakes as soon as he has hit it.
    const drive = () => (scene.impacts.length > 0 ? BRAKE : GO);
    scene.run(8, drive, (state) => {
      if (scene.impacts.length > 0) hitAt ??= state;
      if (!hitAt) return;
      fastestTurn = Math.max(fastestTurn, Math.abs(state.yaw - lastYaw) / dt);
      lastYaw = state.yaw;
      for (const { position } of scene.accidents.scooters.getPlaces(1))
        highest = Math.max(highest, position.y);
    });
    expect(scene.impacts).toHaveLength(1);
    expect(scooter.isDown).toBe(true);
    // Nothing flies up into the air.
    expect(highest).toBeLessThan(0.4);
    // The rickshaw is only turned a little.
    expect(fastestTurn).toBeLessThan(1.5);

    const [{ position, rotation }] = scene.accidents.scooters.getPlaces(1);
    // The walls and parked scooters beside it stay on, however far away the player is.
    expect(getDistance(scene.accidents.getLoose()[0], position)).toBeLessThan(0.1);
    const up = new Vector3(0, 1, 0).applyQuaternion(rotation);
    expect(up.y).toBeLessThan(0.45);
    expect(position.y).toBeGreaterThan(-0.05);
    expect(getDistance(position, hitAt)).toBeLessThan(14);
    const riders = scene.accidents.riders.riders.filter(
      ({ vehicle }) => vehicle === scooter
    );
    expect(riders.length).toBeGreaterThan(0);
    for (const rider of riders) {
      expect(rider.fall.speed).toBe(0);
      expect(rider.fall.lean).toBeCloseTo(Math.PI / 2);
      expect(getDistance(rider, hitAt)).toBeLessThan(12);
      expect(Math.abs(road.nearest(rider.x, rider.z).offset)).toBeLessThanOrEqual(
        STREET.drivingHalfWidth + 0.01
      );
    }
    expect(scene.onKnock).toHaveBeenCalled();
    // They lie still from then on.
    const [before] = scene.accidents.scooters.getPlaces(1);
    scene.run(1, BRAKE);
    const [after] = scene.accidents.scooters.getPlaces(1);
    expect(after.position.distanceTo(before.position)).toBeLessThan(0.05);
  });

  it('clears the scooter away later, and it comes back at the start of the road', async () => {
    scene = await createScene();
    const scooter = scene.keepOnly('scooter', 15, 0);
    scene.run(3, GO);
    expect(scooter.isDown).toBe(true);
    scene.run(8, BRAKE);
    expect(scooter.isAway).toBe(true);
    scene.run(ACCIDENT.scooter.lyingTime + ACCIDENT.scooter.fadeTime + 4, BRAKE);
    expect(scooter.isDown).toBe(false);
    expect(scooter.isAway).toBe(false);
    expect(scooter.distance).toBeLessThan(road.start);
    expect(scene.accidents.getObstacles()).toHaveLength(0);
  });

  it.each(['car', 'tempo', 'bus'])('stops a %s, which later drives on', async (kind) => {
    scene = await createScene();
    const vehicle = scene.keepOnly(kind, 22, 5);
    let longestStep = 0;
    let last = null;
    let heading = 0;
    let stoodFor = 0;
    scene.run(12, GO, () => {
      if (!last && scene.impacts.length > 0) last = { ...vehicle };
      if (!last) return;
      longestStep = Math.max(longestStep, Math.abs(vehicle.distance - last.distance));
      heading = Math.max(heading, Math.abs(vehicle.heading));
      if (vehicle.crash && vehicle.speed === 0) stoodFor += dt;
      last = { ...vehicle };
    });
    expect(scene.impacts.length).toBeGreaterThan(0);
    // No sudden jumps.
    expect(longestStep / dt).toBeLessThan(11);
    expect(heading).toBeLessThanOrEqual(ACCIDENT.vehicle.furthestTurn);
    expect(stoodFor).toBeGreaterThan(ACCIDENT.vehicle.standTime.least);
    const { distance } = vehicle;
    scene.run(12, BRAKE);
    expect(vehicle.crash).toBeNull();
    expect(vehicle.distance).toBeGreaterThan(distance + 15);
  });

  it('turns a car that is hit on one corner, and shoves it sideways when hit there', async () => {
    scene = await createScene({ turn: 1, offset: 4 });
    const car = scene.keepOnly('car', 5, 0, { offset: 4 - 5 * Math.tan(1) + 1 });
    const { offset } = car;
    scene.run(3, GO);
    expect(scene.impacts.length).toBeGreaterThan(0);
    expect(Math.abs(car.heading)).toBeGreaterThan(0.03);
    expect(offset - car.offset).toBeGreaterThan(0.1);
    expect(offset - car.offset).toBeLessThan(1.5);
  });

  it.each([
    ['scooter', 0],
    ['car', 0],
    ['bus', 0],
    ['scooter', Math.PI / 2],
    ['car', Math.PI / 2],
    ['bus', Math.PI / 2]
  ])('never throws a standing rickshaw that a %s hits at %f', async (kind, turn) => {
    scene = await createScene({ turn });
    const start = scene.driving.getState();
    const speed = TRAFFIC.kinds[kind].maxSpeed;
    const vehicle = scene.keepOnly(kind, 0, speed);
    vehicle.distance = PLACE - vehicle.halfLength - (turn ? 0.65 : 1.3) - 0.3;
    let furthest = 0;
    let fastest = 0;
    let last = start;
    scene.run(6, WAIT, (state) => {
      furthest = Math.max(furthest, getDistance(state, start));
      fastest = Math.max(fastest, getDistance(state, last) / dt);
      last = state;
    });
    expect(scene.impacts).toHaveLength(1);
    expect(scene.impacts[0].impact.isRickshawAtFault).toBe(false);
    expect(furthest).toBeLessThan(1.5);
    expect(fastest).toBeLessThan(3.5);
    // It can drive off afterwards.
    const before = scene.driving.getState();
    scene.run(3, GO);
    expect(getDistance(scene.driving.getState(), before)).toBeGreaterThan(4);
  });

  it('slows the rickshaw down without stopping it for good', async () => {
    scene = await createScene();
    scene.keepOnly('scooter', 20, 0);
    let before = 0;
    let after = null;
    scene.run(5, GO, ({ speed }) => {
      if (scene.impacts.length === 0) before = speed;
      else after ??= speed;
    });
    expect(after).toBeLessThan(before * 0.8);
    expect(after).toBeGreaterThan(before * 0.4);
    expect(scene.driving.getState().speed).toBeGreaterThan(3);
  });

  it('clears everything for a new game', async () => {
    scene = await createScene();
    const [scooter, car] = ['scooter', 'car'].map((kind) =>
      scene.traffic.vehicles.find((one) => one.kind === kind)
    );
    scene.traffic.vehicles.splice(0, scene.traffic.vehicles.length, scooter, car);
    const place = {
      isAway: false,
      offset: 0,
      wantedOffset: 0,
      speed: 0,
      cruiseSpeed: 0.01
    };
    Object.assign(scooter, place, { distance: PLACE + 14 });
    Object.assign(car, place, { distance: PLACE + 30 });
    scene.run(6, GO);
    expect(scooter.isDown).toBe(true);
    scene.accidents.reset();
    expect(scooter.isDown).toBe(false);
    expect(car.crash).toBeNull();
    expect(scene.accidents.getObstacles()).toHaveLength(0);
    expect(scene.accidents.getPeopleOnRoad()).toHaveLength(0);
    expect(scene.accidents.scooters.getPlaces(1)).toHaveLength(0);
  });
});

describe('the traffic behind an accident', () => {
  it('gets past what lies on the road, without a jam and without driving over it', async () => {
    const scene = await createScene();
    const { traffic, accidents } = scene;
    const scooter = traffic.vehicles.find(({ kind }) => kind === 'scooter');
    for (const vehicle of traffic.vehicles) {
      const isNear = Math.abs(vehicle.distance - PLACE - 12) < 9;
      if (isNear) vehicle.isAway = true;
    }
    Object.assign(scooter, {
      isAway: false,
      distance: PLACE + 12,
      offset: 0,
      wantedOffset: 0
    });
    Object.assign(scooter, { speed: 0, velocity: 0, cruiseSpeed: 0.01 });
    scene.run(3.5, GO);
    scooter.cruiseSpeed = 8;
    expect(scooter.isDown).toBe(true);
    const stoppedFor = new Map();
    let longest = 0;
    let deepest = 0;
    let passed = 0;
    scene.run(60, BRAKE, () => {
      const lying = accidents.getObstacles();
      for (const vehicle of traffic.vehicles) {
        if (vehicle.isAway) continue;
        const wait = vehicle.speed < 0.3 ? (stoppedFor.get(vehicle) ?? 0) + dt : 0;
        stoppedFor.set(vehicle, wait);
        longest = Math.max(longest, wait);
        const line = PLACE + 40;
        if (vehicle.previous.distance < line && vehicle.distance >= line) passed++;
        const box = { ...vehicle, ...traffic.getPlacement(vehicle) };
        for (const one of lying)
          deepest = Math.max(deepest, getPushOut(box, one)?.depth ?? 0);
      }
    });
    expect(passed).toBeGreaterThan(8);
    expect(longest).toBeLessThan(30);
    expect(deepest).toBeLessThan(0.35);
    scene.world.free();
  });

  it('hardly ever runs into a rickshaw that weaves slowly among it', async () => {
    const scene = await createScene();
    let time = 0;
    for (let i = 0; i < 60; i++) {
      const steer = Math.sin(time * 1.3) * 0.4;
      time += 1;
      scene.run(1, { throttle: scene.driving.getState().speed < 5 ? 1 : 0, steer });
    }
    const blamed = scene.impacts.filter(({ impact }) => !impact.isRickshawAtFault);
    expect(blamed.length).toBeLessThan(4);
    scene.world.free();
  });
});
