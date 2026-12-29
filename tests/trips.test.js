import { beforeAll, describe, expect, it } from 'vitest';
import { BIKE, PHYSICS, TRAFFIC, TRIPS } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { getPushOut } from '../shared/street/footprint.js';
import { giveWay } from '../shared/traffic/givingWay.js';
import { getGround } from '../shared/traffic/roadView.js';
import { packTraffic, readTraffic } from '../shared/traffic/snapshot.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const map = loadMap();
const { road, network, trips, speedBreakers } = map;

// Whether a place is on the tar of any road.
function isOnTar(x, z) {
  const { distance, offset } = road.nearest(x, z);
  const isOnMain = distance > 0 && distance < road.length && Math.abs(offset) < 6.4;
  return isOnMain || network.isOnTar(x, z) || map.kerbs.getLaneGround(x, z) === 'tar';
}

// The four corners of a vehicle that covers `ground`.
function getCorners({ x, z, yaw, halfWidth, halfLength }) {
  return [-1, 1].flatMap((front) =>
    [-1, 1].map((side) => ({
      x: x - Math.sin(yaw) * front * halfLength + Math.cos(yaw) * side * halfWidth,
      z: z - Math.cos(yaw) * front * halfLength - Math.sin(yaw) * side * halfWidth
    }))
  );
}

describe('trips', () => {
  it('turn left and right, and lead over every road around the main road', () => {
    const sides = new Set(
      trips.flatMap(({ path }) => path.turns.map(({ side }) => side))
    );
    expect(sides).toEqual(new Set([-1, 1]));
    for (const { id, path } of network.routes) {
      const { x, z } = path.at(path.length / 2);
      const nearest = Math.min(
        ...trips.flatMap(({ path: { samples } }) =>
          samples.map((sample) => Math.hypot(sample.x - x, sample.z - z))
        )
      );
      expect(nearest, id).toBeLessThan(12);
    }
  });

  it('stay on the tar, also in the turns', () => {
    const { halfWidth, halfLength } = TRAFFIC.kinds.car;
    for (const { path } of trips) {
      const outside = path.samples.filter((sample) =>
        getCorners({ ...sample, halfWidth, halfLength }).some(
          ({ x, z }) => !isOnTar(x, z)
        )
      );
      expect(outside.length / path.samples.length).toBeLessThan(0.005);
    }
  });

  it('find a place again that is on them, also past the end of a round', () => {
    const { path } = trips.find(({ path: { turns } }) => turns.length > 0);
    for (const distance of [40, 400, path.length - 5]) {
      const { x, z } = path.at(distance, 1.5);
      const found = path.locate(x, z, distance - 20);
      expect(found.distance).toBeCloseTo(distance, 0);
      expect(found.offset).toBeCloseTo(1.5, 0);
    }
    const { x, z } = path.at(8);
    expect(path.locate(x, z, path.length - 10).distance).toBeCloseTo(path.length + 8, 0);
  });
});

describe('a trip that only goes through', () => {
  const [{ path }] = trips;

  it('starts and ends in lanes, just before their barricades', () => {
    for (const { x, z } of [path.samples[0], path.samples.at(-1)]) {
      const isThere = map.lanes.some(({ path: lane, end, hasTraffic }) => {
        const { distance, offset } = lane.nearest(x, z);
        return (
          hasTraffic && Math.abs(offset) < 4 && distance > end - 10 && distance < end
        );
      });
      expect(isThere).toBe(true);
    }
  });

  it('jumps from its end to its start, without a place in between or a bend', () => {
    const ends = [path.samples[0], path.samples.at(-1)];
    for (let past = -4; past < 4; past += 0.25) {
      const place = path.at(path.length + past);
      const away = ends.map(({ x, z }) => Math.hypot(place.x - x, place.z - z));
      expect(Math.min(...away)).toBeLessThan(6);
      expect(Math.abs(place.bend)).toBeLessThan(0.02);
    }
  });
});

describe('giving way at a turn', () => {
  it('starts early enough for the fastest bike', () => {
    const { watch, conflict, leastTime } = TRIPS.givingWay;
    const turn = { x: 0, z: 0, from: 20, to: 30, side: 1 };
    const car = {
      path: { turns: [turn], length: 1000 },
      place: { x: 0, z: 5, yaw: 0 },
      size: TRAFFIC.kinds.car,
      halfLength: TRAFFIC.kinds.car.halfLength,
      distance: 15,
      speed: 2,
      waited: 0
    };
    const speed = BIKE.maxSpeed;
    const isWaitingFor = (away) =>
      giveWay(car, [{ place: { x: 0, z: -away, yaw: Math.PI }, speed }], 0.1) < Infinity;
    expect(isWaitingFor(conflict + speed * (leastTime - 0.1))).toBe(true);
    expect(isWaitingFor(watch + 1)).toBe(false);
  });
});

describe('traffic on trips', () => {
  const SECONDS = 90;
  const spots = ['agarkarRoad', 'laneThree'].map((id) => {
    const { path } = network.routes.find((route) => route.id === id);
    return { ...path.at(path.length / 2, 30), speed: 0 };
  });
  const seen = {
    overlaps: 0,
    beside: [],
    stuck: 0,
    turned: new Set(),
    indicated: 0,
    inTurn: 0
  };
  let traffic = null;

  // Runs it once, and notes everything that the tests below look at.
  beforeAll(() => {
    traffic = createTraffic(road, { trips, speedBreakers });
    const { vehicles } = traffic;
    for (let step = 0; step < SECONDS / PHYSICS.timestep; step++) {
      traffic.update(PHYSICS.timestep, { rickshaws: spots });
      if (step % 20 !== 0) continue;
      const present = vehicles.filter(({ isAway }) => !isAway);
      present.forEach((vehicle, i) => {
        const { path, distance, offset, speed, barging, place } = vehicle;
        seen.stuck = Math.max(seen.stuck, vehicle.stuckFor);
        const { lanes } = path.read(distance).room;
        if (speed > 3) {
          seen.beside.push(Math.min(...lanes.map((lane) => Math.abs(lane - offset))));
        }
        for (const turn of path.turns) {
          if (distance < turn.from || distance > turn.to) continue;
          seen.turned.add(turn.side);
          seen.inTurn++;
          if (vehicle.turnSignal === turn.side) seen.indicated++;
        }
        for (const other of present.slice(i + 1)) {
          const apart = Math.hypot(other.place.x - place.x, other.place.z - place.z);
          if (barging || other.barging || apart > 11) continue;
          const touch = getPushOut(getGround(vehicle), getGround(other));
          if (touch?.depth > 0.15) seen.overlaps++;
        }
      });
    }
  }, 60_000);

  it('does not drive through each other', () => {
    expect(seen.overlaps).toBeLessThan(5);
  });

  it('keeps to the lanes', () => {
    const average = seen.beside.reduce((sum, metres) => sum + metres, 0);
    expect(average / seen.beside.length).toBeLessThan(0.35);
  });

  it('turns both ways and indicates', () => {
    expect(seen.turned).toEqual(new Set([-1, 1]));
    // Somebody who has just come back in a turn needs a moment.
    expect(seen.indicated / seen.inTurn).toBeGreaterThan(0.98);
  });

  it('never stands still for ever', () => {
    expect(seen.stuck).toBeLessThan(26);
    const onDuty = traffic.vehicles.filter(({ isEveningOnly }) => !isEveningOnly);
    const moving = onDuty.filter(({ isAway, speed }) => !isAway && speed > 1);
    expect(moving.length).toBeGreaterThan(onDuty.length * 0.6);
  });

  it('has the same vehicles in the same order for every seed', () => {
    const getKinds = (seed) =>
      createTraffic(road, { trips, seed }).vehicles.map(({ kind }) => kind);
    expect(getKinds(1)).toEqual(getKinds(2));
  });

  it('arrives at the other pages where it is', () => {
    const { vehicles } = readTraffic(packTraffic(traffic), traffic.vehicles);
    traffic.vehicles.forEach((vehicle, i) => {
      expect(Math.abs(vehicles[i].distance - vehicle.distance)).toBeLessThan(0.01);
    });
  });
});
