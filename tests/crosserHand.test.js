import { describe, expect, it } from 'vitest';
import { createHand, updateHand } from '../client/world/street/crosserHand.js';
import { createRoadCrossers } from '../client/world/street/roadCrossers.js';
import { PEOPLE, RICKSHAW } from '../shared/config.js';
import { loadFcRoad } from '../shared/map/fcRoad.js';

const FRAME = 1 / 30;
const { hand: HAND } = PEOPLE.crossing;

// Somebody halfway across, walking east unless `direction` is -1.
function createWalker({ direction = 1, ...rest } = {}) {
  return {
    ...createHand({ isOnPhone: false, pattern: 0 }),
    distance: 100,
    offset: 0,
    direction,
    turn: (-direction * Math.PI) / 2,
    isWaiting: false,
    fall: null,
    hornLeft: 0,
    run: 0,
    ...rest
  };
}

// A vehicle 10 metres before the walker: heading north is 1, south is -1.
const createVehicle = (direction, rest) => ({
  distance: 100 - direction * 10,
  direction,
  speed: 8,
  halfLength: 1,
  ...rest
});

// Lets time go by and returns the largest change of the arm in one frame.
function pass(walker, vehicles, seconds, others = []) {
  let sharpest = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    const before = walker.hand;
    updateHand(walker, vehicles, [walker, ...others], FRAME);
    sharpest = Math.max(sharpest, Math.abs(walker.hand - before));
  }
  return sharpest;
}

describe('the hand people show while crossing', () => {
  it('is the one on the side that the vehicle comes from', () => {
    for (const direction of [1, -1]) {
      for (const heading of [1, -1]) {
        const walker = createWalker({ direction });
        pass(walker, [createVehicle(heading)], 1);
        expect(walker.hand).toBe(heading * direction);
      }
    }
  });

  it('stays down when nothing is coming', () => {
    const passed = createVehicle(1, { distance: 110 });
    const stopped = createVehicle(1, { speed: 0 });
    const far = createVehicle(1, { distance: 90 - HAND.reach });
    const walker = createWalker();
    pass(walker, [passed, stopped, far], 1);
    expect(walker.hand).toBe(0);
  });

  it('stays down at the kerb, on the phone, after a horn, when running or fallen', () => {
    const busy = [
      { isWaiting: true },
      createHand({ isOnPhone: true, pattern: 0 }),
      { hornLeft: 2 },
      { run: 1 },
      { fall: {} }
    ];
    for (const state of busy) {
      const walker = createWalker(state);
      pass(walker, [createVehicle(1)], 1);
      expect(walker.hand).toBe(0);
    }
  });

  it('changes arms smoothly when the next vehicle comes from the other side', () => {
    const walker = createWalker();
    const most = FRAME / HAND.raiseTime + 1e-6;
    expect(pass(walker, [createVehicle(1)], 1)).toBeLessThan(most);
    expect(pass(walker, [createVehicle(-1)], 3)).toBeLessThan(most);
    expect(walker.hand).toBe(-1);
    pass(walker, [], 3);
    expect(walker.hand).toBe(0);
  });

  it('is not stretched through somebody walking beside them', () => {
    const walker = createWalker();
    pass(walker, [createVehicle(1)], 1, [createWalker({ distance: 99.1 })]);
    expect(walker.hand).toBe(0);
    pass(walker, [createVehicle(1)], 1, [createWalker({ distance: 100.9 })]);
    expect(walker.hand).toBe(1);
  });

  it('is shown by most people, also to the rickshaw of the player', () => {
    const { road, layout, crossings } = loadFcRoad();
    const { crossers, update } = createRoadCrossers(road, layout, crossings);
    const share = crossers.filter(({ showsHand }) => showsHand).length / crossers.length;
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.8);

    const crosser = crossers.find(({ showsHand }) => showsHand);
    const others = crossers.filter((other) => other !== crosser);
    for (const other of others) other.distance += 500;
    Object.assign(crosser, { isWaiting: false, direction: 1, offset: -5 });
    crosser.turn = -Math.PI / 2;
    const place = road.at(crosser.distance - 20, 3);
    for (let i = 0; i < 20; i++)
      update({ ...place, speed: RICKSHAW.maxSpeed / 4 }, FRAME);
    expect(crosser.hand).toBeGreaterThan(0.9);
  });
});
