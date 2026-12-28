import { describe, expect, it } from 'vitest';
import { createRoadCrossers } from '../shared/people/roadCrossers.js';
import { PHYSICS, RICKSHAW, TRAFFIC } from '../shared/config.js';
import { loadWholeRoad } from './wholeRoad.js';
import { loadMap } from '../shared/maps/index.js';
import { getAcceleration } from '../shared/traffic/following.js';
import { getSignalColour } from '../shared/traffic/signalTimer.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const BLOCKED_AT = 300;

// Runs the traffic and calls `check` after every step.
function simulate(traffic, seconds, surroundings = {}, check = () => {}) {
  for (let i = 0; i < seconds / PHYSICS.timestep; i++) {
    traffic.update(PHYSICS.timestep, surroundings);
    check();
  }
}

// Counts how often a vehicle drives past the given point.
function createPassCounter(traffic, point) {
  let count = 0;
  return {
    check() {
      for (const { isAway, previous, distance } of traffic.vehicles) {
        if (!isAway && previous.distance < point && distance >= point) count++;
      }
    },
    getCount: () => count
  };
}

// Pairs of moving vehicles that are inside each other.
function findOverlaps(vehicles) {
  const present = vehicles.filter(({ isAway }) => !isAway);
  return present.flatMap((vehicle, i) =>
    present
      .slice(i + 1)
      .filter(
        (other) =>
          Math.abs(other.distance - vehicle.distance) <
            vehicle.halfLength + other.halfLength - 0.05 &&
          Math.abs(other.offset - vehicle.offset) <
            vehicle.halfWidth + other.halfWidth - 0.05
      )
  );
}

describe('traffic', () => {
  const { road, layout, crossings } = loadWholeRoad();
  const { trips, speedBreakers } = loadMap();

  it('keeps flowing without vehicles driving through each other', () => {
    const traffic = createTraffic(road);
    const passes = createPassCounter(traffic, BLOCKED_AT);
    let overlaps = 0;
    simulate(traffic, 120, {}, () => {
      overlaps += findOverlaps(traffic.vehicles).length;
      passes.check();
    });
    expect(overlaps).toBe(0);
    expect(passes.getCount()).toBeGreaterThan(15);
  });

  it('goes round a rickshaw stopped in the middle of the road without hitting it', () => {
    const traffic = createTraffic(road);
    const rickshaw = { ...road.at(BLOCKED_AT), speed: 0 };
    const passes = createPassCounter(traffic, BLOCKED_AT + 5);
    let hits = 0;
    simulate(traffic, 90, { rickshaws: [rickshaw] }, () => {
      passes.check();
      hits += traffic.vehicles.filter(
        ({ isAway, distance, offset, halfLength, halfWidth }) =>
          !isAway &&
          Math.abs(distance - BLOCKED_AT) < halfLength + RICKSHAW.halfLength - 0.05 &&
          Math.abs(offset) < halfWidth + RICKSHAW.halfWidth - 0.05
      ).length;
    });
    expect(hits).toBe(0);
    expect(passes.getCount()).toBeGreaterThan(8);
  });

  it('moves over by steering, never by sliding sideways or twitching', () => {
    const traffic = createTraffic(road);
    let time = 0;
    // Rash riders lean further over, but they do not twitch either.
    const steepest = { calm: 0, rash: 0 };
    const sharpest = { calm: 0, rash: 0 };
    const surroundings = { rickshaws: [{}] };
    // Weaves slowly through the traffic, stopping now and then.
    const moveRickshaw = () => {
      time += PHYSICS.timestep;
      const place = road.at(60 + time * 4, 2.5 * Math.sin(time * 0.8));
      surroundings.rickshaws[0] = { ...place, speed: 4 };
    };
    moveRickshaw();
    simulate(traffic, 90, surroundings, () => {
      moveRickshaw();
      for (const vehicle of traffic.vehicles) {
        const { isAway, previous, offset, speed, turnRate } = vehicle;
        if (isAway) continue;
        const habits = vehicle.size.habits ?? 'calm';
        const sideways = Math.abs(offset - previous.offset) / PHYSICS.timestep;
        // Creeping round something takes sharper turns than driving along.
        if (speed > 5) steepest[habits] = Math.max(steepest[habits], sideways / speed);
        else expect(sideways).toBeLessThan(speed * 0.8 + 0.01);
        // Scooters lean by how hard they corner, so a jump in this would show as a twitch.
        const cornering = turnRate * speed - previous.turnRate * previous.speed;
        // Running into the rickshaw stops them at once, which may jolt them.
        const isImpact = previous.speed - speed > 1;
        if (isImpact) continue;
        sharpest[habits] = Math.max(sharpest[habits], Math.abs(cornering));
      }
    });
    expect(steepest.calm).toBeLessThan(0.4);
    expect(steepest.rash).toBeLessThan(0.5);
    expect(sharpest.calm).toBeLessThan(0.3);
    expect(sharpest.rash).toBeLessThan(0.5);
  });

  it('never gets stuck for good with people crossing', () => {
    // With the round trips, as in the game.
    const traffic = createTraffic(road, { trips, speedBreakers });
    const crossers = createRoadCrossers(road, layout, crossings);
    const farAway = { x: 5000, z: 5000, yaw: 0, speed: 0 };
    const surroundings = { people: [] };
    const stoppedFor = new Map();
    let longest = 0;
    simulate(traffic, 180, surroundings, () => {
      crossers.update([farAway], PHYSICS.timestep, traffic.vehicles);
      surroundings.people = crossers.getPeopleInTraffic();
      for (const vehicle of traffic.vehicles) {
        const isStopped = !vehicle.isAway && vehicle.speed < 0.3;
        const time = isStopped ? (stoppedFor.get(vehicle) ?? 0) + PHYSICS.timestep : 0;
        stoppedFor.set(vehicle, time);
        longest = Math.max(longest, time);
      }
    });
    expect(longest).toBeLessThan(25);
  });

  it('speeds up steadily when pushed from behind', () => {
    const traffic = createTraffic(road);
    const isPushable = ({ kind, isAway, isWrongWay, distance }) =>
      kind === 'car' && !isAway && !isWrongWay && distance > 200;
    const car = traffic.vehicles.find(isPushable);
    const rickshaw = { speed: car.cruiseSpeed + 1.5 };
    const surroundings = { rickshaws: [rickshaw] };
    // Stays right behind the car, touching it.
    const follow = () => {
      const behind = car.distance - car.halfLength - RICKSHAW.halfLength - 0.05;
      Object.assign(rickshaw, road.at(behind, car.offset));
    };
    let lastChange = 0;
    let stutters = 0;
    follow();
    simulate(traffic, 3, surroundings, () => {
      follow();
      const change = car.speed - car.previous.speed;
      if (change * lastChange < -1e-4) stutters++;
      lastChange = change;
    });
    expect(car.speed).toBeGreaterThan(car.cruiseSpeed + 0.5);
    expect(stutters).toBeLessThan(3);
  });

  it('gets past a stopped rickshaw at any angle, almost never reversing', () => {
    for (const angle of [0, 0.6, 1.15, Math.PI / 2, 2.7]) {
      const traffic = createTraffic(road);
      const place = road.at(BLOCKED_AT, 0);
      const rickshaw = { ...place, yaw: place.yaw + angle, speed: 0 };
      const arrivals = new Map();
      const reversed = new Set();
      let slowest = 0;
      let time = 0;
      simulate(traffic, 60, { rickshaws: [rickshaw] }, () => {
        time += PHYSICS.timestep;
        for (const vehicle of traffic.vehicles) {
          const ahead = (BLOCKED_AT - vehicle.distance) * vehicle.direction;
          const isNear = !vehicle.isAway && Math.abs(ahead) < vehicle.halfLength + 12;
          if (!isNear) arrivals.delete(vehicle);
          else if (ahead > 0 && !arrivals.has(vehicle)) arrivals.set(vehicle, time);
          if (isNear && vehicle.reverseLeft > 0) reversed.add(vehicle);
          if (isNear && ahead > 0) {
            slowest = Math.max(slowest, time - arrivals.get(vehicle));
          }
        }
      });
      expect(slowest).toBeLessThan(12);
      expect(reversed.size).toBeLessThan(2);
    }
  });

  it('stops for people standing across the whole road', () => {
    const traffic = createTraffic(road);
    const people = [-3, -1.5, 0, 1.5, 3].map((offset) => ({
      distance: BLOCKED_AT,
      offset
    }));
    // Vehicles already beside them when they appear are not at fault.
    simulate(traffic, 5, { people });
    const passes = createPassCounter(traffic, BLOCKED_AT);
    simulate(traffic, 30, { people }, passes.check);
    expect(passes.getCount()).toBe(0);
  });

  it('stops at red lights, apart from the drivers who jump them', () => {
    const traffic = createTraffic(road);
    const crossedOnRed = [];
    simulate(traffic, 120, {}, () => {
      const colours = traffic.getSignalColours();
      road.signals.forEach((distance, i) => {
        if (colours[i] !== 'red') return;
        const line = distance - TRAFFIC.signal.stopBefore;
        const crossing = traffic.vehicles.filter(
          (vehicle) =>
            !vehicle.isAway &&
            !vehicle.isWrongWay &&
            vehicle.previous.distance + vehicle.halfLength < line &&
            vehicle.distance + vehicle.halfLength >= line
        );
        crossedOnRed.push(...crossing);
      });
    });
    expect(crossedOnRed.length).toBeGreaterThan(0);
    expect(crossedOnRed.every(({ jumpsSignals }) => jumpsSignals)).toBe(true);
  });

  it('brings vehicles back after they leave at the end of the road', () => {
    const traffic = createTraffic(road);
    simulate(traffic, 180);
    const present = traffic.vehicles.filter(({ isAway }) => !isAway);
    expect(present.length).toBeGreaterThan(traffic.vehicles.length * 0.8);
  });

  it('happens the same way every time for the same seed', () => {
    const [first, second] = [createTraffic(road), createTraffic(road)];
    simulate(first, 20);
    simulate(second, 20);
    const getDistances = ({ vehicles }) => vehicles.map(({ distance }) => distance);
    expect(getDistances(first)).toEqual(getDistances(second));
  });

  it('points vehicles the way they are going', () => {
    const traffic = createTraffic(road);
    simulate(traffic, 10);
    for (const vehicle of traffic.vehicles.filter(({ isAway }) => !isAway)) {
      const { yaw } = traffic.getPlacement(vehicle);
      const roadYaw = road.at(vehicle.distance).yaw;
      expect(Math.sign(Math.cos(yaw - roadYaw))).toBe(vehicle.direction);
    }
  });
});

describe('rash riders', () => {
  const { road, speedBreakers } = loadWholeRoad();
  const isRash = ({ size }) => size.habits === 'rash';
  const isCalmScooter = ({ kind, isWrongWay }) => kind === 'scooter' && !isWrongWay;
  const getAverage = (values) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

  it('get ahead faster and swerve more than scooters do, but hit nobody', () => {
    const traffic = createTraffic(road, { speedBreakers });
    const swerving = new Map(traffic.vehicles.map((vehicle) => [vehicle, 0]));
    let overlaps = 0;
    simulate(traffic, 120, {}, () => {
      overlaps += findOverlaps(traffic.vehicles).length;
      for (const vehicle of traffic.vehicles) {
        if (vehicle.isAway) continue;
        const moved = Math.abs(vehicle.offset - vehicle.previous.offset);
        swerving.set(vehicle, swerving.get(vehicle) + moved);
      }
    });
    const measure = (isMeant, read) =>
      getAverage(traffic.vehicles.filter(isMeant).map(read));
    const isRashAhead = (vehicle) => isRash(vehicle) && !vehicle.isWrongWay;
    const readMetres = ({ travelled }) => travelled;
    const readSwerving = (vehicle) => swerving.get(vehicle);
    expect(overlaps).toBe(0);
    expect(measure(isRashAhead, readMetres)).toBeGreaterThan(
      measure(isCalmScooter, readMetres) * 1.15
    );
    expect(measure(isRashAhead, readSwerving)).toBeGreaterThan(
      measure(isCalmScooter, readSwerving) * 1.5
    );
  });

  it('mostly jump red lights', () => {
    const riders = createTraffic(road).vehicles.filter(isRash);
    const jumpers = riders.filter(({ jumpsSignals }) => jumpsSignals);
    expect(jumpers.length / riders.length).toBeGreaterThan(0.5);
  });
});

describe('following', () => {
  const vehicle = {
    speed: 8,
    cruiseSpeed: 8,
    size: TRAFFIC.kinds.car,
    habits: TRAFFIC.habits.calm
  };

  it('holds its speed on an empty road and brakes behind something stopped', () => {
    expect(getAcceleration(vehicle, Infinity, 0)).toBeCloseTo(0);
    expect(getAcceleration(vehicle, 8, 0)).toBeLessThan(-1);
  });
});

describe('signal timer', () => {
  it('goes from green to amber to red and round again', () => {
    const { green, amber, red } = TRAFFIC.signal;
    const colours = Array.from({ length: green + amber + red + 1 }, (_, second) =>
      getSignalColour(second, 0)
    );
    const order = colours.filter((colour, i) => colour !== colours[i - 1]);
    expect(new Set(order)).toEqual(new Set(['green', 'amber', 'red']));
    expect(colours.at(-1)).toBe(colours[0]);
  });
});
