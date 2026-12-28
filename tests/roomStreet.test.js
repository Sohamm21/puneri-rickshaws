import { describe, expect, it } from 'vitest';
import { createTrafficSource } from '../client/network/trafficSource.js';
import { createRoomStreet } from '../server/roomStreet.js';
import {
  ACCIDENT,
  PHYSICS,
  ROOM,
  STREET_SHARING,
  TRAFFIC_SHARING
} from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { createRandom } from '../shared/random.js';
import { findStartSlots } from '../shared/street/startSlots.js';
import { packCrash, readCrash } from '../shared/traffic/crashMessage.js';
import { canHaveCrashed, createAccidentLimit } from '../shared/traffic/crashRules.js';
import { getTrafficBytes, packTraffic, readTraffic } from '../shared/traffic/snapshot.js';
import { getSignal } from '../shared/traffic/givingWay.js';
import { createTraffic } from '../shared/traffic/traffic.js';

const map = loadMap();
const { road, speedBreakers, trips } = map;
const startSlots = findStartSlots(map, ROOM.maxPlayers);
const dt = PHYSICS.timestep;
const IMPACT = {
  hardness: 0.6,
  vehicle: { push: { x: 2, z: -1 }, velocity: { x: 0.5, z: -5 }, turn: 0.4 }
};

describe('a snapshot of the traffic', () => {
  it('is small, and says where everybody is and what they do', () => {
    const traffic = createTraffic(road, { speedBreakers, trips });
    for (let i = 0; i < 600; i++) traffic.update(dt);
    const crashed = traffic.vehicles.find((one) => one.kind === 'car' && !one.isAway);
    traffic.crash(crashed, IMPACT);
    const bytes = packTraffic(traffic);
    expect(bytes.length * STREET_SHARING.perSecond).toBeLessThan(15_500);

    const snapshot = readTraffic(bytes, traffic.vehicles);
    expect(snapshot.time).toBeCloseTo(10);
    snapshot.vehicles.forEach((read, i) => {
      const vehicle = traffic.vehicles[i];
      expect(Math.abs(read.distance - vehicle.distance)).toBeLessThan(0.02);
      expect(read.offset).toBeCloseTo(vehicle.offset);
      expect(read.isAway).toBe(vehicle.isAway);
      expect(read.isCrashed).toBe(vehicle.crash !== null);
      expect(read.signal).toBe(getSignal(vehicle));
    });
    expect(readTraffic(bytes, traffic.vehicles.slice(0, 3))).toBeNull();
  });
});

describe('the message about an accident', () => {
  it('arrives as it was sent', () => {
    const crash = readCrash(packCrash(4, IMPACT, { x: 3, z: -80 }), 10);
    expect(crash).toEqual({ index: 4, impact: IMPACT, rickshaw: { x: 3, z: -80 } });
  });

  it('is refused if it is nonsense, and cut down if it is too much', () => {
    const message = packCrash(4, IMPACT, { x: 0, z: 0 });
    for (const bad of [null, 'x', [], [...message, 1], message.with(1, NaN)]) {
      expect(readCrash(bad, 10)).toBeNull();
    }
    expect(readCrash(message, 4)).toBeNull();
    expect(readCrash(message.with(0, -1), 10)).toBeNull();
    expect(readCrash(message.with(7, 1e12), 10)).toBeNull();
    const { impact } = readCrash(
      message.map((number, i) => (i > 0 && i < 7 ? 1e9 : number)),
      10
    );
    const { velocity, turn } = impact.vehicle;
    expect(impact.hardness).toBe(1);
    expect(Math.hypot(velocity.x, velocity.z)).toBeLessThan(20.01);
    expect(turn).toBe(ACCIDENT.vehicle.hardestTurn);
  });

  it('counts only close by, and not too often', () => {
    const vehicle = { isAway: false, crash: null, halfLength: 2 };
    const here = { x: 0, z: 0 };
    const far = { x: 0, z: 30 };
    const at = (place, player, claimed) => ({ place, player, claimed });
    expect(canHaveCrashed(vehicle, at(here, here, here))).toBe(true);
    expect(canHaveCrashed(vehicle, at(here, far, here))).toBe(false);
    expect(canHaveCrashed(vehicle, at(here, far, far))).toBe(false);
    expect(canHaveCrashed({ ...vehicle, isAway: true }, at(here, here, here))).toBe(
      false
    );
    const isAllowed = createAccidentLimit(TRAFFIC_SHARING.crash);
    const { mostInLimitTime, limitTime } = TRAFFIC_SHARING.crash;
    for (let i = 0; i < mostInLimitTime; i++) expect(isAllowed(0)).toBe(true);
    expect(isAllowed(0.1)).toBe(false);
    expect(isAllowed(limitTime + 0.1)).toBe(true);
  });
});

describe('the traffic of a room', () => {
  const create = (seed = 7) => createRoomStreet(map, { seed, startSlots });

  it('starts clear of everybody, and does not race after a pause', () => {
    const traffic = create();
    for (const vehicle of traffic.vehicles.filter(({ isAway }) => !isAway)) {
      const { x, z } = traffic.getPlacement(vehicle);
      for (const slot of startSlots) {
        expect(Math.hypot(slot.x - x, slot.z - z)).toBeGreaterThan(20);
      }
    }
    const mover = traffic.vehicles.find(({ isAway }) => !isAway);
    const before = mover.distance;
    traffic.advance(60, { rickshaws: [] });
    expect(Math.abs(mover.distance - before)).toBeLessThan(5);
  });

  it('lets a two-wheeler lie in the way, and brings it back later', () => {
    const traffic = create();
    for (let i = 0; i < 100; i++) traffic.advance(0.1, { rickshaws: [] });
    const index = traffic.vehicles.findIndex(
      (vehicle) => vehicle.size.isTwoWheeler && !vehicle.isAway
    );
    const scooter = traffic.vehicles[index];
    const { x, z } = traffic.getPlacement(scooter);
    const crash = readCrash(packCrash(index, IMPACT, { x, z }), traffic.vehicles.length);
    expect(traffic.crash(crash, { x: x + 50, z })).toBe(false);
    expect(traffic.crash(crash, { x, z })).toBe(true);
    expect(traffic.crash(crash, { x, z })).toBe(false);
    for (let i = 0; i < 180; i++) traffic.advance(0.1, { rickshaws: [] });
    expect(scooter.isDown).toBe(true);
    for (let i = 0; i < 100; i++) traffic.advance(0.1, { rickshaws: [] });
    expect(scooter.isDown).toBe(false);
  });
});

describe('a page that follows the traffic of a room', () => {
  const STANDING = { ...road.at(300, 1), y: 0, speed: 0 };

  // A server and a page whose messages take 100 ms, give or take 40, both ways. The clock of the page
  // is 50 seconds ahead.
  function connect({ seed = 7, onStep = () => {} } = {}) {
    const random = createRandom(seed);
    const room = createRoomStreet(map, { seed, startSlots });
    let now = 50;
    const page = createTrafficSource(road, { speedBreakers, trips }, () => now);
    const line = [];
    let steps = 0;
    let arrivesAt = 0;
    const send = (deliver) => {
      // Messages never overtake each other.
      arrivesAt = Math.max(arrivesAt, now + 0.06 + random() * 0.08);
      line.push({ at: arrivesAt, deliver });
    };

    function run(seconds) {
      for (const end = now + seconds; now < end;) {
        now += dt;
        room.advance(dt, { rickshaws: [STANDING] });
        if (++steps % 5 === 0) {
          const bytes = room.pack().subarray(0, getTrafficBytes(room.vehicles.length));
          send(() => page.receive(bytes, 0.06));
        }
        while (line[0]?.at <= now) line.shift().deliver();
        page.update(dt);
        onStep(page, room);
      }
    }

    return { room, page, run, send };
  }

  // Metres between the same vehicle on the page and on the server.
  function getApart(page, room, i) {
    const [shown, real] = [page, room].map((one) => one.getPlacement(one.vehicles[i]));
    return Math.hypot(shown.x - real.x, shown.z - real.z);
  }

  it('shows everybody where they are now, without jumps or sliding back', () => {
    const apart = [];
    let fastestBack = 0;
    const jerks = [];
    const speeds = new Map();
    let isMeasuring = false;
    const { page, run } = connect({
      onStep(shown, room) {
        if (!isMeasuring) return;
        shown.vehicles.forEach((vehicle, i) => {
          const { isAway, distance, direction, previous } = vehicle;
          const metres = getApart(shown, room, i);
          // Nobody sees those who are far away, and they take longer steps.
          const place = shown.getPlacement(vehicle);
          const isFar = Math.hypot(place.x - STANDING.x, place.z - STANDING.z) > 150;
          // One of them can have left through the end of a trip just before the other.
          const { startsAgain, length } = vehicle.path;
          const isAtJump = startsAgain && (distance < 10 || distance > length - 10);
          if (isAway || room.vehicles[i].isAway || isFar || isAtJump) {
            speeds.delete(i);
            return;
          }
          // The server has just put it somewhere else, after a jam, and the page hears of it in a moment.
          if (metres > 60) return;
          apart.push(metres);
          const speed = ((distance - previous.distance) * direction) / dt;
          if (vehicle.rolling >= 0) fastestBack = Math.max(fastestBack, -speed);
          // Just put in its place at the start of the road, without driving there.
          if (speed === 0 && vehicle.speed > 1) {
            speeds.delete(i);
            return;
          }
          if (speeds.has(i)) {
            jerks.push(Math.abs(speed - speeds.get(i)));
          }
          speeds.set(i, speed);
        });
      }
    });
    page.share(true);
    expect(page.vehicles.every(({ isAway }) => isAway)).toBe(true);
    run(3);
    isMeasuring = true;
    run(60);
    apart.sort((a, b) => a - b);
    const average = apart.reduce((sum, metres) => sum + metres, 0) / apart.length;
    const nearlyAll = apart[Math.floor(apart.length * 0.99)];
    // Only a vehicle that stops dead on the server changes its speed by more in one step.
    const jerky = jerks.filter((jerk) => jerk > 0.7).length;
    expect(jerky / jerks.length).toBeLessThan(0.001);
    expect(average).toBeLessThan(0.2);
    expect(nearlyAll).toBeLessThan(0.8);
    expect(apart.at(-1)).toBeLessThan(2.5);
    expect(fastestBack).toBeLessThan(TRAFFIC_SHARING.follow.backingSpeed + 0.1);
  });

  it('shows an accident at once, and only one time', () => {
    const { room, page, run, send } = connect();
    page.share(true);
    run(5);
    const index = page.vehicles.findIndex(
      (vehicle) => vehicle.size.isTwoWheeler && !vehicle.isAway
    );
    const place = page.getPlacement(page.vehicles[index]);
    const numbers = packCrash(index, IMPACT, place);
    page.crash(page.vehicles[index], IMPACT);
    expect(page.vehicles[index].isAway).toBe(true);
    // Snapshots from before the accident do not bring it back.
    run(0.1);
    expect(page.vehicles[index].isAway).toBe(true);
    expect(room.crash(readCrash(numbers, room.vehicles.length), place)).toBe(true);
    let shown;
    send(() => (shown = page.receiveCrash(numbers)));
    run(3);
    expect(shown).toBeNull();
    expect(page.vehicles[index].isAway).toBe(true);
  });

  it('shows the accident of somebody else, also with a car', () => {
    const { room, page, run, send } = connect();
    page.share(true);
    run(5);
    const index = room.vehicles.findIndex(
      ({ kind, isAway }) => kind === 'car' && !isAway
    );
    const place = room.getPlacement(room.vehicles[index]);
    const numbers = packCrash(index, IMPACT, place);
    room.crash(readCrash(numbers, room.vehicles.length), place);
    let shown;
    send(() => (shown = page.receiveCrash(numbers)));
    run(0.3);
    expect(shown.vehicle).toBe(page.vehicles[index]);
    expect(page.vehicles[index].crash.jolt.along).not.toBe(0);
    run(1.5);
    expect(getApart(page, room, index)).toBeLessThan(0.5);
    run(10);
    expect(page.vehicles[index].crash).toBeNull();
  });

  it('brings a vehicle back that the server does not believe had an accident', () => {
    const { page, run } = connect();
    page.share(true);
    run(5);
    const scooter = page.vehicles.find((one) => one.size.isTwoWheeler && !one.isAway);
    page.crash(scooter, IMPACT);
    run(STREET_SHARING.confirmTime + 0.3);
    expect(scooter.isAway).toBe(false);
  });

  it('goes back to its own traffic after the room', () => {
    const { page, run } = connect();
    const { vehicles } = page;
    const alone = createTraffic(road, { speedBreakers, trips });
    page.share(true);
    run(5);
    page.share(false);
    expect(page.vehicles).toBe(vehicles);
    for (let i = 0; i < 60; i++) {
      page.update(dt, {});
      alone.update(dt, {});
    }
    expect(page.vehicles.map(({ distance }) => distance)).toEqual(
      alone.vehicles.map(({ distance }) => distance)
    );
  });
});
