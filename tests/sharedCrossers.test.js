import { describe, expect, it, vi } from 'vitest';
import { createCrosserSource } from '../client/network/crosserSource.js';
import { createTrafficSource } from '../client/network/trafficSource.js';
import { createRoomStreet } from '../server/roomStreet.js';
import { PHYSICS, RICKSHAW, ROOM, STREET_SHARING } from '../shared/config.js';
import { loadMap } from '../shared/maps/index.js';
import { packCrossers, readCrossers } from '../shared/people/crosserSnapshot.js';
import { packKnockdown, readKnockdown } from '../shared/people/knockdownMessage.js';
import { createRoadCrossers } from '../shared/people/roadCrossers.js';
import { createRandom } from '../shared/random.js';
import { findStartSlots } from '../shared/street/startSlots.js';
import { getTrafficBytes } from '../shared/traffic/snapshot.js';

const map = loadMap();
const { road, layout, crossings, speedBreakers } = map;
const startSlots = findStartSlots(map, ROOM.maxPlayers);
const dt = PHYSICS.timestep;
const FAR_AWAY = { x: 5000, z: 5000, yaw: 0, speed: 0 };

// A server and a page whose messages take 100 ms, give or take 40.
function connect({ onStep = () => {} } = {}) {
  const random = createRandom(3);
  const room = createRoomStreet(map, { seed: 11, startSlots });
  let now = 20;
  let steps = 0;
  let arrivesAt = 0;
  const line = [];
  const onKnockdown = vi.fn();
  const getNow = () => now;
  const traffic = createTrafficSource(road, { speedBreakers }, getNow);
  const people = createCrosserSource(map, {
    onKnockdown,
    getTiming: traffic.getTiming,
    getNow
  });
  traffic.share(true);
  people.share(true);
  const send = (deliver) => {
    arrivesAt = Math.max(arrivesAt, now + 0.06 + random() * 0.08);
    line.push({ at: arrivesAt, deliver });
  };

  function run(seconds, rickshaw = FAR_AWAY) {
    for (const end = now + seconds; now < end;) {
      now += dt;
      room.advance(dt, { rickshaws: [rickshaw] });
      if (++steps % 5 === 0) {
        const bytes = room.pack();
        const middle = getTrafficBytes(room.vehicles.length);
        send(() => {
          traffic.receive(bytes.subarray(0, middle), 0.06);
          people.receive(bytes.subarray(middle));
        });
      }
      while (line[0]?.at <= now) line.shift().deliver();
      traffic.update(dt);
      people.update([rickshaw], dt, traffic.vehicles);
      onStep(people, room);
    }
  }
  return { room, people, run, send, onKnockdown };
}

// Metres between the same person on the page and on the server.
const getApart = (shown, real) =>
  Math.hypot(shown.distance - real.distance, shown.offset - real.offset);

// Lets the server put somebody in the middle of the road. Returns a fast rickshaw that touches them
// on the page.
function standInFront({ room, people, run }, id) {
  Object.assign(room.crossers[id], { isWaiting: false, offset: 0 });
  run(0.3);
  const { distance, offset } = people.crossers[id];
  return { ...road.at(distance - 1.5, offset), speed: 10 };
}

describe('people who cross the road of a room', () => {
  it('fit in few bytes', () => {
    const { crossers, update } = createRoadCrossers(road, layout, crossings);
    for (let i = 0; i < 600; i++) update([FAR_AWAY], 1 / 30);
    const bytes = packCrossers(crossers);
    expect(bytes.length).toBeLessThan(200);
    readCrossers(bytes, crossers).forEach((read, i) => {
      expect(getApart(read, crossers[i])).toBeLessThan(0.05);
      expect(read.velocity.across).toBeCloseTo(crossers[i].velocity.across, 1);
      expect(read.arm).toBe(crossers[i].handChoice.side);
      expect(read.isFallen).toBe(false);
    });
    expect(readCrossers(bytes, crossers.slice(1))).toBeNull();
  });

  it('are the same on the page, and take steps for every metre', () => {
    const apart = [];
    let isMeasuring = false;
    let furthestStep = 0;
    let longestSlide = 0;
    const before = new Map();
    const { people, run } = connect({
      onStep(shown, room) {
        shown.crossers.forEach((crosser, i) => {
          const last = before.get(i);
          const { distance, offset, stride } = crosser;
          before.set(i, { distance, offset, stride });
          if (!isMeasuring) return;
          apart.push(getApart(crosser, room.crossers[i]));
          const metres = getApart(crosser, last);
          furthestStep = Math.max(furthestStep, metres / dt);
          if (metres > 0.0005 && stride === last.stride) longestSlide = metres;
        });
      }
    });
    run(2);
    isMeasuring = true;
    run(60);
    apart.sort((a, b) => a - b);
    const average = apart.reduce((sum, metres) => sum + metres, 0) / apart.length;
    expect(people.crossers.some(({ stride }) => stride > 20)).toBe(true);
    expect(average).toBeLessThan(0.15);
    expect(apart.at(-1)).toBeLessThan(0.8);
    expect(furthestStep).toBeLessThan(4);
    expect(longestSlide).toBe(0);
  });

  it('fall at once for whoever hits them, once, and the same for everybody', () => {
    const street = connect();
    const { room, people, run, send, onKnockdown } = street;
    run(3);
    const id = 0;
    const rickshaw = standInFront(street, id);
    people.update([rickshaw], dt, []);
    expect(onKnockdown).toHaveBeenCalledOnce();
    const [numbers] = onKnockdown.mock.lastCall;
    expect(people.crossers[id].fall).not.toBeNull();
    const { fall } = people.crossers[id];

    const claim = readKnockdown(numbers, room.crossers.length);
    expect(room.knockDown(claim, { x: rickshaw.x + 40, z: rickshaw.z })).toBe(false);
    expect(room.knockDown(claim, rickshaw)).toBe(true);
    expect(room.knockDown(claim, rickshaw)).toBe(false);
    send(() => people.receiveKnockdown(numbers));
    run(3);
    expect(people.crossers[id].fall).toBe(fall);
    expect(onKnockdown).toHaveBeenCalledOnce();
    expect(getApart(people.crossers[id], room.crossers[id])).toBeLessThan(0.3);
    expect(people.getPeopleOnRoad()).toHaveLength(1);
    // Later somebody else stands at the kerb.
    run(40);
    expect(people.crossers[id].fall).toBeNull();
    expect(getApart(people.crossers[id], room.crossers[id])).toBeLessThan(0.8);
  });

  it('also fall when somebody else hits them, without slowing this player down', () => {
    const street = connect();
    const { room, people, run, send, onKnockdown } = street;
    run(3);
    const rickshaw = standInFront(street, 2);
    const { crossers } = room;
    const hit = { ...crossers[2], fall: { pose: 0.7 } };
    const numbers = packKnockdown(hit, rickshaw);
    expect(room.knockDown(readKnockdown(numbers, crossers.length), rickshaw)).toBe(true);
    send(() => people.receiveKnockdown(numbers));
    run(2);
    expect(people.crossers[2].fall.pose).toBeCloseTo(0.7);
    expect(getApart(people.crossers[2], crossers[2])).toBeLessThan(0.35);
    expect(onKnockdown).not.toHaveBeenCalled();
  });

  it('stand again if the server does not believe it, and lie there for a late page', () => {
    const street = connect();
    const { room, people, run } = street;
    run(3);
    people.update([standInFront(street, 1)], dt, []);
    expect(people.crossers[1].fall).not.toBeNull();
    run(STREET_SHARING.confirmTime + 0.3);
    expect(people.crossers[1].fall).toBeNull();

    const crosser = room.crossers[4];
    const { distance, offset, turn } = crosser;
    const rickshaw = { ...road.at(distance - 1, offset), speed: 9 };
    room.knockDown(
      { id: 4, place: { distance, offset, turn }, pose: 0.2, rickshaw },
      rickshaw
    );
    expect(crosser.fall).not.toBeNull();
    run(1);
    expect(people.getPlacement(people.crossers[4]).fall.lean).toBeCloseTo(Math.PI / 2);
  });

  it('make the traffic of the room wait for them', () => {
    const { room, run } = connect();
    run(5);
    const crosser = room.crossers[6];
    const car = room.vehicles.find(({ kind }) => kind === 'car');
    const hold = { isWaiting: false, offset: 0, speed: 0 };
    Object.assign(crosser, hold);
    Object.assign(car, {
      isAway: false,
      distance: crosser.distance - 25,
      offset: 0,
      wantedOffset: 0
    });
    let isPast = false;
    for (let i = 0; i < 60; i++) {
      Object.assign(crosser, hold);
      run(0.05);
      const isBeside = Math.abs(car.offset - crosser.offset) > car.halfWidth;
      isPast ||= car.distance > crosser.distance && !isBeside;
    }
    expect(isPast).toBe(false);
  });

  it('are the page’s own again after the room', () => {
    const { people, run } = connect();
    run(5);
    people.share(false);
    const alone = createRoadCrossers(road, layout, crossings);
    for (let i = 0; i < 300; i++) {
      people.update([FAR_AWAY], 1 / 30, []);
      alone.update([FAR_AWAY], 1 / 30, []);
    }
    expect(people.crossers.map(({ offset }) => offset)).toEqual(
      alone.crossers.map(({ offset }) => offset)
    );
  });
});

describe('the message about somebody who was knocked over', () => {
  it('is refused if it is nonsense, and cut down if it is too much', () => {
    const crosser = { id: 3, distance: 50, offset: 1, turn: 1.5, fall: { pose: 0.4 } };
    const message = packKnockdown(crosser, { x: 1, z: -50, yaw: 0.2, speed: 9 });
    expect(readKnockdown(message, 25)).toEqual({
      id: 3,
      place: { distance: 50, offset: 1, turn: 1.5 },
      pose: 0.4,
      rickshaw: { x: 1, z: -50, yaw: 0.2, speed: 9 }
    });
    for (const bad of [null, 'x', [], message.slice(1), message.with(2, 0.5)]) {
      expect(readKnockdown(bad, 25)).toBeNull();
    }
    expect(readKnockdown(message, 3)).toBeNull();
    const fast = readKnockdown(message.with(8, 9000), 25);
    expect(fast.rickshaw.speed).toBeLessThan(2 * RICKSHAW.maxSpeed);
  });
});
