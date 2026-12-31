import { beforeAll, describe, expect, it } from 'vitest';
import { createTrafficFollower } from '../client/network/trafficFollower.js';
import { createVehicleBounce } from '../client/world/traffic/vehicleBounce.js';
import { PHYSICS } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { angleDifference } from '../shared/math.js';
import { getPotholeDepth } from '../shared/street/potholes.js';
import { getBreakerHeight } from '../shared/street/speedBreakers.js';
import { packTraffic } from '../shared/traffic/snapshot.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const map = loadMap();
const { road, trips, speedBreakers } = map;
const DEGREES = 180 / Math.PI;
const SECONDS = 150;
// Steps between two messages of the server, and the seconds that one is on its way.
const STEPS_BETWEEN = 4;
const DELAY = 0.05;
// Somebody everywhere beside the road, so that every vehicle takes small steps.
const watchers = [250, 450, 640].map((distance) => ({
  ...road.at(distance, 12),
  speed: 0
}));

// The ground as trafficView.js gives it to the springs.
const getGroundDepth = (x, z) =>
  getPotholeDepth(map.potholes, x, z) -
  getBreakerHeight(speedBreakers, x, z) -
  map.surfaceHeightAt(x, z);

// The fastest that a bus turns, leans and nods between two steps, in degrees a second, and how far it leans.
function createWatch() {
  const most = { straight: 0, corner: 0, roll: 0, pitch: 0, lean: 0 };
  const known = new Map();

  function watch(traffic, bus) {
    if (bus.isAway) {
      known.delete(bus);
      return;
    }
    const place = traffic.getPlacement(bus);
    const { distance, offset } = road.nearest(place.x, place.z);
    let last = known.get(bus);
    // Also when it starts its trip again at the other end.
    if (!last || Math.hypot(place.x - last.x, place.z - last.z) > 5)
      last = { bounce: createVehicleBounce(getGroundDepth), steps: 0 };
    const { pitch, roll } = last.bounce(place, bus, PHYSICS.timestep);
    // It needs a moment after it has come onto the road.
    if (last.steps > 60) {
      const perSecond = DEGREES / PHYSICS.timestep;
      const turned = Math.abs(angleDifference(last.yaw, place.yaw)) * perSecond;
      const isStraight = distance > 230 && distance < 640 && Math.abs(offset) < 6;
      const kind = isStraight ? 'straight' : 'corner';
      most[kind] = Math.max(most[kind], turned);
      most.roll = Math.max(most.roll, Math.abs(roll - last.roll) * perSecond);
      most.pitch = Math.max(most.pitch, Math.abs(pitch - last.pitch) * perSecond);
      most.lean = Math.max(most.lean, Math.abs(roll) * DEGREES);
    }
    known.set(bus, { ...last, steps: last.steps + 1, ...place, pitch, roll });
  }

  return { most, watch };
}

describe('the ride of a bus', () => {
  const alone = createWatch();
  const inRoom = createWatch();

  // The same traffic, seen by somebody who is alone and by a page in a room.
  beforeAll(() => {
    const own = createTraffic(road, { trips, speedBreakers });
    const page = createTraffic(road, { trips, speedBreakers });
    const follower = createTrafficFollower(page.vehicles);
    follower.reset();
    const isBus = ({ kind }) => kind === 'bus';
    for (let step = 0; step < SECONDS / PHYSICS.timestep; step++) {
      const now = step * PHYSICS.timestep + DELAY;
      own.update(PHYSICS.timestep, { rickshaws: watchers });
      if (step % STEPS_BETWEEN === 0) follower.receive(packTraffic(own), now, DELAY);
      follower.update(PHYSICS.timestep, now);
      for (const bus of own.vehicles.filter(isBus)) alone.watch(own, bus);
      for (const bus of page.vehicles.filter(isBus)) inRoom.watch(page, bus);
    }
  }, 120_000);

  it.each([
    ['alone', alone],
    ['in a room', inRoom]
  ])('is calm for somebody %s', (name, { most }) => {
    expect(most.straight).toBeGreaterThan(1);
    expect(most.straight).toBeLessThan(9);
    expect(most.corner).toBeLessThan(45);
    expect(most.roll).toBeLessThan(6);
    expect(most.pitch).toBeLessThan(4);
    expect(most.lean).toBeLessThan(3.2);
  });
});
