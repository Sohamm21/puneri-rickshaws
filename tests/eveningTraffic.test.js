import { describe, expect, it } from 'vitest';
import { PHYSICS } from '../shared/config.js';
import { createRoomStreet } from '../server/roomStreet.js';
import { loadMap } from '../shared/maps/index.js';
import { getTrafficBytes } from '../shared/traffic/snapshot.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const map = loadMap();
const { road, trips, speedBreakers } = map;
const SECONDS = 240;
// Beside the road, so nobody has to drive round them.
const SPOT = { ...road.at(300, 30), speed: 0 };
const count = ({ vehicles }) => vehicles.filter(({ isAway }) => !isAway).length;

// Runs the traffic for some seconds, and calls `check` twice a second.
function run(traffic, seconds, check = () => {}) {
  for (let step = 0; step < seconds / PHYSICS.timestep; step++) {
    traffic.update(PHYSICS.timestep, { rickshaws: [SPOT] });
    if (step % 30 === 0) check(step * PHYSICS.timestep);
  }
}

// How much of the traffic stands in each half of the time, and the longest that anybody does.
function measureJams(options) {
  const traffic = createTraffic(road, { trips, speedBreakers, ...options });
  const standing = [0, 0];
  const present = [0, 0];
  let longest = 0;
  run(traffic, SECONDS, (time) => {
    const half = time < SECONDS / 2 ? 0 : 1;
    for (const { isAway, stuckFor } of traffic.vehicles) {
      if (isAway) continue;
      present[half]++;
      if (stuckFor > 0) standing[half]++;
      longest = Math.max(longest, stuckFor);
    }
  });
  return { shares: standing.map((some, half) => some / present[half]), longest };
}

describe('traffic in the evening', () => {
  it('has about a quarter more vehicles, in messages as long as by day', () => {
    const [day, evening] = [false, true].map((isEvening) =>
      createTraffic(road, { trips, speedBreakers, isEvening })
    );
    run(day, 20);
    run(evening, 20);
    expect(count(evening) / count(day)).toBeGreaterThan(1.18);
    expect(count(evening) / count(day)).toBeLessThan(1.32);
    expect(getTrafficBytes(evening.vehicles.length)).toBe(
      getTrafficBytes(day.vehicles.length)
    );
  });

  it('changes when it gets dark, but never where somebody can see it', () => {
    const traffic = createTraffic(road, { trips, speedBreakers });
    const byDay = count(traffic);
    const getAway = ({ x, z }) => Math.hypot(x - SPOT.x, z - SPOT.z);
    let nearest = Infinity;
    for (const isOn of [true, false]) {
      traffic.setEvening(isOn);
      let before = traffic.vehicles.map(({ isAway }) => isAway);
      for (let step = 0; step < 60 / PHYSICS.timestep; step++) {
        traffic.update(PHYSICS.timestep, { rickshaws: [SPOT] });
        traffic.vehicles.forEach((vehicle, i) => {
          if (vehicle.isEveningOnly && vehicle.isAway !== before[i])
            nearest = Math.min(nearest, getAway(vehicle.place));
        });
        before = traffic.vehicles.map(({ isAway }) => isAway);
      }
      if (isOn) expect(count(traffic)).toBeGreaterThan(byDay + 6);
    }
    expect(nearest).toBeGreaterThan(65);
    expect(traffic.vehicles.some((one) => one.isEveningOnly && !one.isAway)).toBe(false);
  });

  it('is the same for a whole room', () => {
    const create = (timeOfDay) =>
      createRoomStreet(map, { seed: 7, startSlots: [], timeOfDay });
    expect(count(create('blue'))).toBeGreaterThan(count(create('day')));
    expect(create('blue').vehicles).toHaveLength(create('day').vehicles.length);
  });

  it.each([5150, 11, 77])(
    'does not jam more and more, with seed %i',
    (seed) => {
      for (const isEvening of [false, true]) {
        const { shares, longest } = measureJams({ seed, isEvening });
        expect(shares[1]).toBeLessThan(0.06);
        expect(longest).toBeLessThan(20);
      }
    },
    60_000
  );
});
