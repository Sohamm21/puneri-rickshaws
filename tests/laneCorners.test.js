import { describe, expect, it } from 'vitest';
import { createDriving } from '../client/rickshaw/driving.js';
import { createParkedCars } from '../client/world/parkedCars.js';
import { createParkedScooters } from '../client/world/parkedScooters.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { addStreetColliders } from '../client/world/streetColliders.js';
import { PHYSICS, STREET } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { isInOpening, moveOutOfOpening } from '../shared/street/kerbs.js';
import { isNearLane } from '../shared/street/lanes.js';
import { isInsideOutline } from '../shared/street/outlines.js';
import { createRoadPath } from '../shared/street/roadPath.js';
import { angleDifference, clamp } from '../shared/math.js';

const map = loadMap();
const { road, lanes, kerbs, layout, surfaceHeightAt } = map;
const openLanes = lanes.filter(({ end }) => end !== null);

describe('corners of the lanes', () => {
  it('are round, at both sides of every open lane', () => {
    for (const lane of openLanes) {
      const own = kerbs.corners.filter(({ ends }) =>
        ends.some((end) => end.lane === lane)
      );
      expect(own.length).toBeGreaterThanOrEqual(2);
    }
    const onRoad = kerbs.corners.filter(({ ends }) => ends[1].lane === null);
    const wide = onRoad.filter(({ radius }) => radius >= 3);
    expect(wide.length / onRoad.length).toBeGreaterThan(0.8);
  });

  it('join both kerbs without a step or a kink', () => {
    for (const { arc, centre, radius, ends } of kerbs.corners) {
      [arc[0], arc.at(-1)].forEach(([x, z], i) => {
        const { path, kerb, side } = ends[i];
        expect(Math.abs(path.nearest(x, z).offset * side - kerb)).toBeLessThan(0.1);
        expect(Math.hypot(x - centre.x, z - centre.z)).toBeCloseTo(radius, 1);
      });
    }
  });

  it('leave footpath in front of the walls', () => {
    for (const { radius, centre, kite, wallLine } of kerbs.corners) {
      const [x, z] = wallLine[1];
      if (!isInsideOutline(kite, x, z)) continue;
      expect(Math.hypot(x - centre.x, z - centre.z)).toBeLessThan(radius - 0.3);
    }
  });

  it('are as high as they look', () => {
    for (const { arc, centre } of kerbs.corners) {
      const [x, z] = arc[Math.floor(arc.length / 2)];
      const beside = (share) =>
        surfaceHeightAt(x + (centre.x - x) * share, z + (centre.z - z) * share);
      expect(beside(0.12)).toBe(STREET.footpathHeight);
      expect(beside(-0.05)).toBeLessThan(0.05);
    }
  });

  it('let the tar run into the lane without a step', () => {
    for (const lane of openLanes) {
      let before = surfaceHeightAt(...Object.values(lane.path.at(0)).slice(0, 2));
      for (let along = 0.1; along < 20; along += 0.1) {
        const { x, z } = lane.path.at(along);
        const height = surfaceHeightAt(x, z);
        expect(Math.abs(height - before)).toBeLessThan(0.012);
        before = height;
      }
      const { x, z } = lane.path.at(40, lane.halfWidth - 0.3);
      expect(surfaceHeightAt(x, z)).toBe(STREET.footpathHeight);
    }
  });

  it('are kept clear', () => {
    const things = Object.entries(layout)
      .filter(([, items]) => Array.isArray(items))
      .flatMap(([, items]) => items)
      .filter(({ distance }) => distance !== undefined);
    expect(things.length).toBeGreaterThan(500);
    for (const { side, distance } of things) {
      expect(isInOpening(layout.kerbOpenings, side, distance)).toBe(false);
    }
  });

  it('push things out to the nearest side', () => {
    const openings = { east: [{ from: 10, to: 20 }], west: [] };
    expect(moveOutOfOpening(openings, 'east', 12, 1)).toBe(9);
    expect(moveOutOfOpening(openings, 'east', 18, 1)).toBe(21);
    expect(moveOutOfOpening(openings, 'west', 18, 1)).toBeNull();
  });
});

describe('turning at the lanes', () => {
  const SPEED = 7.5;
  // The walls of the roads around FC Road are far from these corners, and only cost time.
  const mapWithoutRoutes = { ...map, network: { ...map.network, routes: [] } };

  async function createStreetWorld() {
    const world = await createPhysicsWorld();
    addStreetColliders(world, mapWithoutRoutes);
    createParkedScooters(world, road, surfaceHeightAt, layout.parkedScooters);
    createParkedCars(world, map, {});
    return world;
  }

  // The way from FC Road into a lane, coming from the south (1) or the north (-1).
  function createRoute({ path, side }, direction) {
    const { distance } = road.nearest(path.at(7).x, path.at(7).z);
    const inLane = side === 'east' ? -1 : 1;
    const points = [];
    for (let before = 24; before >= 6; before -= 3) {
      points.push(road.at(distance - direction * before, direction * 1.5));
    }
    for (let along = 11; along <= 32; along += 3) {
      points.push(path.at(along, along < 14 ? 0 : inLane * 0.3));
    }
    return points.map(({ x, z }) => [x, z]);
  }

  function steerAlong(route, { x, z, yaw }) {
    const target = route.at(route.nearest(x, z).distance + 4.5);
    const wantedYaw = Math.atan2(x - target.x, z - target.z);
    return clamp(angleDifference(yaw, wantedYaw) * 3, -1, 1);
  }

  // Drives along all routes at once, as players would. Returns how many seconds each one took, or
  // null for those that got stuck.
  async function drive(routes) {
    const world = await createStreetWorld();
    const drivers = routes.map((route) => ({
      route,
      rickshaw: createDriving(world, route.at(0)),
      time: null
    }));
    for (let time = 0; time < 12; time += PHYSICS.timestep) {
      if (drivers.every((driver) => driver.time !== null)) break;
      for (const driver of drivers) {
        const { route, rickshaw } = driver;
        const state = rickshaw.getState();
        const isThere = route.nearest(state.x, state.z).distance > route.length - 4;
        if (isThere) driver.time ??= time;
        const isDriving = driver.time === null;
        const throttle = isDriving && state.speed < SPEED ? 1 : 0;
        const brake = isDriving ? 0 : 1;
        const steer = isDriving ? steerAlong(route, state) : 0;
        rickshaw.update({ throttle, brake, steer }, PHYSICS.timestep);
      }
      world.step();
    }
    world.free();
    return drivers.map(({ time }) => time);
  }

  it('works into and out of every one, from and to both directions', async () => {
    // Lanes that are close together take turns, so that the rickshaws do not meet.
    for (const turn of [0, 1, 2]) {
      const group = openLanes.filter((_, i) => i % 3 === turn);
      for (const direction of [1, -1]) {
        const into = group.map((lane) => createRoute(lane, direction));
        for (const points of [into, into.map((route) => [...route].reverse())]) {
          const routes = points.map(createRoadPath);
          const times = await drive(routes);
          times.forEach((time, i) => {
            const name = `lane at ${group[i].distance}, direction ${direction}`;
            expect(time, name).not.toBeNull();
            expect(routes[i].length / time, name).toBeGreaterThan(4.5);
          });
        }
      }
    }
  });

  it('is not blocked by anything that stands still', () => {
    for (const { x, z } of [...layout.trees, ...layout.lamps, ...layout.cornerPosts]) {
      expect(isNearLane(lanes, x, z, 0)).toBe(false);
    }
  });
});
