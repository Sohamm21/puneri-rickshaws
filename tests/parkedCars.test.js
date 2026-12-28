import RAPIER from '@dimforge/rapier3d-compat';
import { describe, expect, it, vi } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createParkedCars } from '../client/world/parkedCars.js';
import { createParkedScooters } from '../client/world/parkedScooters.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { addStreetColliders } from '../client/world/streetColliders.js';
import { getPlayerSize } from '../shared/playerSize.js';
import { PARKED_CAR, PHYSICS } from '../shared/config.js';
import { CAR_FOOTPRINT } from '../shared/street/carParking.js';
import { loadMap } from '../shared/maps/index.js';
import { getPushOut } from '../shared/street/footprint.js';

const dt = PHYSICS.timestep;
const TOP_SPEED = 14;
// Metres and radians below which nobody sees a car move.
const NOTHING = 0.001;
const NO_TRAFFIC = { vehicles: [] };
// A straight road along z, with the middle at x = 0.
const ROAD = { nearest: (x) => ({ offset: x }) };

// Rolls towards a car without steering, `push` ({ x, z }) being its velocity from the start.
function launch(driving, push) {
  driving.takeHit({ push, turn: 0 });
}

const turnedBy = (car, home) => Math.abs(car.yaw - home.yaw);
const movedBy = (car, home) => Math.hypot(car.x - home.x, car.z - home.z);

describe('a parked car', () => {
  let world;
  let cars;
  let driving;
  let onAccident;
  let onKnock;

  // A rickshaw starts at { x, z, yaw } at `speed`, and a car stands in the middle of the street.
  // `solid` lists fixed boxes around it.
  async function hit({ x, z, yaw = 0, speed, seconds = 4, solid = [], more = [] }) {
    world = await createPhysicsWorld();
    onAccident = vi.fn();
    onKnock = vi.fn();
    const parkedCars = [{ x: 0, z: 0, yaw: 0, kerbSide: 0 }, ...more];
    solid.forEach(addWall);
    driving = createDriving(world, { x, z, yaw });
    cars = createParkedCars(
      world,
      { road: ROAD, surfaceHeightAt: () => 0, layout: { parkedCars } },
      { driving, traffic: NO_TRAFFIC, onAccident, onKnock }
    );
    world.step();
    launch(driving, { x: -Math.sin(yaw) * speed, z: -Math.cos(yaw) * speed });
    return run(seconds);
  }

  function addWall({ x, z, halfWidth, halfLength }) {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfWidth, 1, halfLength).setTranslation(x, 1, z)
    );
  }

  // Returns the last place of the first car and the most that happened to it and the rickshaw.
  function run(seconds, input = { throttle: 0, steer: 0 }) {
    const seen = { rock: 0, bounce: 0, last: { x: 0, z: 0, yaw: 0 } };
    for (let time = 0; time < seconds; time += dt) {
      driving.update(input, dt);
      cars.update(dt);
      world.step();
      const car = cars.getMoved(1).find(({ index }) => index === 0);
      if (!car) continue;
      const rocks = Math.abs(car.pitch) + Math.abs(car.roll);
      seen.rock = Math.max(seen.rock, rocks);
      if (rocks > 0.003) seen.lastRock = time;
      seen.last = car;
      seen.hitAt ??= time;
      seen.firstRoll ??= car.roll;
      seen.bounce = Math.min(seen.bounce, driving.getState().speed);
    }
    return seen;
  }

  const HOME = { x: 0, z: 0, yaw: 0 };
  // Rickshaw places from which it runs into the side, the front and a corner of the car.
  const FROM = {
    side: { x: 4, z: 0, yaw: Math.PI / 2 },
    'side near the end': { x: 4, z: -1.4, yaw: Math.PI / 2 },
    front: { x: 0, z: 5, yaw: 0 },
    angle: { x: 3.6, z: 2.6, yaw: 0.75 }
  };

  const degrees = (radians) => (radians * 180) / Math.PI;

  it.each([
    ['side', 0.4, 0.6, 0, 1],
    ['side near the end', 0.4, 0.6, 2, 10],
    ['front', 0.4, 0.6, 0, 1],
    ['angle', 0.1, 0.4, 0, 10]
  ])(
    'slides a little when hit at top speed: %s',
    async (from, least, most, leastTurn, mostTurn) => {
      const { last, bounce } = await hit({ ...FROM[from], speed: TOP_SPEED });
      expect(onAccident).toHaveBeenCalledTimes(1);
      expect(movedBy(last, HOME)).toBeGreaterThan(least);
      expect(movedBy(last, HOME)).toBeLessThan(most);
      expect(degrees(turnedBy(last, HOME))).toBeGreaterThanOrEqual(leastTurn);
      expect(degrees(turnedBy(last, HOME))).toBeLessThan(mostTurn);
      // It bounces off, but is never thrown back.
      expect(bounce).toBeGreaterThan(-1);
      const stopped = run(1).last;
      expect(movedBy(stopped, last)).toBeLessThan(NOTHING);
    }
  );

  it('slides further the harder it is hit', async () => {
    const moved = [];
    for (const speed of [5, 8, TOP_SPEED]) {
      const { last } = await hit({ ...FROM.side, speed });
      moved.push(movedBy(last, HOME));
    }
    expect(moved[0]).toBeGreaterThan(0.02);
    expect(moved[0]).toBeLessThan(0.08);
    expect(moved[1]).toBeGreaterThan(moved[0] * 2);
    expect(moved[2]).toBeGreaterThan(moved[1] * 2);
  });

  it('rocks away from the hit, and is still again within about a second', async () => {
    const soft = await hit({ ...FROM.side, speed: 5 });
    const hard = await hit({ ...FROM.side, speed: TOP_SPEED });
    expect(degrees(hard.rock)).toBeGreaterThan(degrees(soft.rock) * 2);
    expect(degrees(hard.rock)).toBeLessThan(5);
    // From the right, so its right side goes up first.
    expect(hard.firstRoll).toBeGreaterThan(0);
    expect(hard.lastRock - hard.hitAt).toBeLessThan(1.2);
  });

  it('only rocks after a light touch, without an alarm', async () => {
    const { last, rock } = await hit({ ...FROM.side, x: 2.6, speed: 3.2 });
    expect(rock).toBeGreaterThan(0.002);
    expect(rock).toBeLessThan(0.02);
    expect(movedBy(last, HOME)).toBeLessThan(NOTHING);
    expect(onAccident).not.toHaveBeenCalled();
    expect(onKnock).toHaveBeenCalledTimes(1);
    expect(onKnock.mock.calls[0][0]).toBeLessThan(0.2);
    expect(cars.getAlarmDistance(HOME)).toBeNull();
  });

  it('is only scraped by a rickshaw that brushes past', async () => {
    const start = { x: 2, z: 6, yaw: 0.1, speed: TOP_SPEED };
    const { last } = await hit({ ...start, seconds: 1 });
    expect(onAccident).not.toHaveBeenCalled();
    expect(movedBy(last, HOME)).toBeLessThan(NOTHING);
    expect(driving.getState().speed).toBeGreaterThan(9);
  });

  it('is not shoved along by the engine of a rickshaw that leans on it', async () => {
    const { last } = await hit({ ...FROM.side, speed: 8 });
    const after = run(4, { throttle: 1, steer: 0 }).last;
    expect(movedBy(after, last)).toBeLessThan(NOTHING);
    expect(onAccident).toHaveBeenCalledTimes(1);
  });

  it('sounds its alarm for a few seconds after a hard hit', async () => {
    await hit({ ...FROM.side, speed: 8, seconds: 2 });
    expect(cars.getAlarmDistance({ x: 0, z: 10 })).toBeCloseTo(10, 0);
    run(PARKED_CAR.alarm.time);
    expect(cars.getAlarmDistance(HOME)).toBeNull();
    expect(cars.getMoved(1)).toHaveLength(0);
  });

  it('stops at a wall, and rocks the car it is pushed against', async () => {
    // 20 cm behind the car.
    const wall = {
      x: -CAR_FOOTPRINT.halfWidth - 0.3,
      z: 0,
      halfWidth: 0.1,
      halfLength: 3
    };
    const { last } = await hit({ ...FROM.side, speed: TOP_SPEED, solid: [wall] });
    expect(-last.x).toBeGreaterThan(0.12);
    expect(-last.x).toBeLessThan(0.202);

    const next = { x: 0, z: -4.1, yaw: 0, kerbSide: 0 };
    await hit({ ...FROM.front, speed: TOP_SPEED, seconds: 1, more: [next] });
    const [first, second] = cars.getMoved(1);
    expect(first.z).toBeGreaterThan(-0.262);
    expect(movedBy(second, next)).toBeLessThan(NOTHING);
  });

  it('knocks over a scooter that stands behind it', async () => {
    await hit({ ...FROM.side, x: 6, speed: 1, seconds: 0 });
    const place = { x: -CAR_FOOTPRINT.halfWidth - 0.5, z: 0, yaw: 0 };
    const scooters = createParkedScooters(world, ROAD, () => 0, [place]);
    driving.returnToStart();
    launch(driving, { x: -TOP_SPEED, z: 0 });
    let fastest = 0;
    for (let time = 0; time < 3; time += dt) {
      run(dt / 2);
      scooters.update(HOME, dt);
      world.forEachActiveRigidBody((body) => {
        if (!body.isDynamic()) return;
        if (Math.abs(body.translation().x - place.x) > 1.5) return;
        const { x, z } = body.linvel();
        fastest = Math.max(fastest, body.translation().x < 0 ? Math.hypot(x, z) : 0);
      });
    }
    const [scooter] = scooters.getMoved(1);
    expect(scooter.position.x).toBeLessThan(place.x - 0.05);
    expect(fastest).toBeLessThan(4);
  });

  it('is what it looks like: its collider moves along', async () => {
    const { last } = await hit({ ...FROM['side near the end'], speed: TOP_SPEED });
    const touching = [];
    world.intersectionsWithPoint({ x: last.x - 0.8, y: 0.7, z: 0 }, (found) => {
      touching.push(found);
      return true;
    });
    expect(touching).toHaveLength(1);
  });

  it('is back where it was parked for a new game', async () => {
    await hit({ ...FROM['side near the end'], speed: TOP_SPEED, seconds: 1 });
    driving.returnToStart();
    cars.reset();
    const [car] = cars.getMoved(1);
    expect(car).toMatchObject({ ...HOME, lift: 0, lean: 0, pitch: 0, roll: 0 });
    expect(car.isAlarmed).toBe(false);
    expect(cars.getObstacles()).toHaveLength(0);
    // Hitting it again gives the same accident.
    launch(driving, { x: -TOP_SPEED, z: 0 });
    expect(movedBy(run(3).last, HOME)).toBeGreaterThan(0.4);
  });
});

describe('the parked cars of the street', () => {
  // Rams many of the cars from the road side and from its end, and looks where it stops.
  it('never end up inside anything', async () => {
    const map = loadMap();
    const world = await createPhysicsWorld();
    addStreetColliders(world, map);
    let hitter = null;
    const cars = createParkedCars(world, map, {
      // Stands in for a rickshaw that comes from one side, so all cars can be hit in turn.
      driving: {
        getTouch: (collider) => {
          const { x, z } = collider.translation();
          const isTarget = Math.hypot(x - hitter.x, z - hitter.z) < 0.01;
          return isTarget ? { away: hitter.away, distance: 0 } : null;
        },
        getState: () => ({
          ...getPlayerSize({}),
          ...hitter,
          x: hitter.from.x,
          z: hitter.from.z
        }),
        getWeight: () => ({}),
        getVelocity: () => ({
          x: -hitter.away.x * TOP_SPEED,
          z: -hitter.away.z * TOP_SPEED
        }),
        rollOn() {},
        takeHit() {}
      },
      traffic: NO_TRAFFIC
    });
    world.step();

    // Boxes of everything else that never moves, from the colliders themselves.
    const getDeepest = (place) => {
      let deepest = 0;
      const car = { ...place, ...CAR_FOOTPRINT };
      world.forEachCollider((collider) => {
        const shape = collider.halfExtents();
        const isGround = !shape || shape.x > 100;
        if (isGround || collider.parent()?.isDynamic()) return;
        const { x, z } = collider.translation();
        if (Math.hypot(x - place.x, z - place.z) < 0.01) return;
        const { y, w } = collider.rotation();
        const box = { x, z, yaw: 2 * Math.atan2(y, w) };
        const size = { halfWidth: shape.x, halfLength: shape.z };
        deepest = Math.max(deepest, getPushOut(car, { ...box, ...size })?.depth ?? 0);
      });
      return deepest;
    };

    const moved = [];
    const worse = [];
    // All of them would take half a minute.
    map.layout.parkedCars.forEach((home, i) => {
      if (i % 5 !== 0) return;
      const before = getDeepest(home);
      // From the road, the front or the back in turn, and beside the middle.
      const way = home.yaw + (i % 3 === 0 ? 0 : i % 3 === 1 ? Math.PI : Math.PI / 2);
      const away = { x: Math.sin(way), z: Math.cos(way) };
      const from = {
        x: home.x + away.x * 2 + away.z,
        z: home.z + away.z * 2 - away.x
      };
      hitter = { x: home.x, z: home.z, yaw: way, away, from };
      let last = home;
      for (let step = 0; step < 60; step++) {
        cars.update(dt);
        world.step();
        last = cars.getMoved(1).find(({ index }) => index === i) ?? last;
      }
      moved.push(movedBy(last, home));
      worse.push(getDeepest(last) - before);
      cars.reset();
      cars.getMoved(1);
    });
    world.free();
    expect(moved.filter((metres) => metres > 0.05).length).toBeGreaterThan(10);
    expect(Math.max(...moved)).toBeLessThan(0.6);
    expect(Math.max(...worse)).toBeLessThan(0.005);
  });
});
