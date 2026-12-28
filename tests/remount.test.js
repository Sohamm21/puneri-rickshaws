import { describe, expect, it } from 'vitest';
import {
  createRemount,
  createSteps,
  fromPlace,
  toPlace
} from '../client/bike/remount.js';
import { BIKE, PHYSICS } from '../shared/config.js';

const dt = PHYSICS.timestep;
const { downTime, remount: REMOUNT } = BIKE.fall;
const always = (place, direction, reach) => reach;

// Lets a rider who lies at `body` get back to a bike that slides on at `slide` metres a second until
// 1.4 seconds after the fall. Returns every frame of it.
function comeBack({ body, bike = {}, slide = 0, getFreeWay = always, lieSide = 1 }) {
  const remount = createRemount({ getFreeWay });
  const now = { x: 0, y: 0, z: 0, yaw: 0, lie: lieSide, ...bike };
  const frames = [];
  for (let time = 0; time <= downTime; time += dt) {
    if (time < 1.4) now.z -= slide * dt;
    const done = remount.update(time, { yaw: 0, isStill: time > 0.8, ...body }, now, dt);
    frames.push({ time, ...done, seen: done.place && toPlace(now, done.place) });
  }
  return frames;
}

describe('the way back to the bike', () => {
  it('turns places of the bike into the world and back', () => {
    const bike = { x: 3, z: -7, yaw: 2.1 };
    const seen = toPlace(bike, fromPlace(bike, { right: 1.2, back: -0.4 }));
    expect(seen.right).toBeCloseTo(1.2);
    expect(seen.back).toBeCloseTo(-0.4);
  });

  it('lies, gets up, goes there and climbs on, in time', () => {
    const frames = comeBack({ body: { x: 2, z: -4 } });
    const at = (wanted) => frames.find(({ time }) => time >= wanted);
    expect(at(0.8).risen).toBe(0);
    expect(at(1.6).risen).toBe(1);
    expect(at(1.6).mounted).toBe(0);
    expect(at(REMOUNT.arriveAt + dt).gone).toBe(1);
    expect(frames.at(-1).mounted).toBeGreaterThan(0.95);
  });

  it.each([
    ['ahead', { x: 0.3, z: -5 }],
    ['behind', { x: -0.4, z: 4 }],
    ['to the left', { x: -3, z: 0 }],
    ['far away', { x: 5, z: -6 }],
    ['still sliding', { x: 1, z: -4, isStill: false }]
  ])('arrives beside the bike from where he lies %s', (_, body) => {
    for (const yaw of [0, 1.3, -2.5]) {
      for (const slide of [0, 6]) {
        const frames = comeBack({ body, bike: { yaw }, slide });
        const { seen, side } = frames.at(-1);
        expect(Math.abs(seen.right)).toBeLessThanOrEqual(REMOUNT.aside.lying + 0.01);
        expect(Math.sign(seen.right)).toBe(side);
        expect(seen.back).toBeCloseTo(REMOUNT.behind);
      }
    }
  });

  it('goes round the bike to the side with room, never over it', () => {
    const getFreeWay = (place, { x }, reach) => (x > 0 ? 0.5 : reach);
    const frames = comeBack({ body: { x: 2, z: -0.3 }, getFreeWay });
    expect(frames.at(-1).side).toBe(-1);
    const crossing = frames.filter(({ seen }) => seen && Math.abs(seen.right) < 0.2);
    for (const { seen } of crossing) expect(Math.abs(seen.back)).toBeGreaterThan(0.9);
  });

  it('gets there although there is no room anywhere', () => {
    const frames = comeBack({ body: { x: 2, z: -3 }, getFreeWay: () => 0 });
    expect(frames.at(-1).seen.back).toBeCloseTo(REMOUNT.behind);
  });
});

describe('steps', () => {
  it('keeps every foot where it was put down, and near the body', () => {
    const steps = createSteps();
    steps.reset({ [-1]: { x: -0.1, z: 0 }, 1: { x: 0.1, z: 0 } });
    let before = null;
    let count = 0;
    for (let i = 0; i < 60; i++) {
      const place = { x: 0, z: -4 * i * dt, yaw: 0 };
      const feet = steps.update(place, dt);
      for (const [j, foot] of feet.entries()) {
        const last = before?.[j];
        expect(Math.abs(foot.z - place.z)).toBeLessThan(0.9);
        if (last?.lift === 0 && foot.lift === 0) expect(foot.z).toBe(last.z);
        if (last?.lift === 0 && foot.lift > 0) count++;
      }
      expect(feet.some(({ lift }) => lift === 0)).toBe(true);
      before = feet;
    }
    expect(count).toBeGreaterThan(4);
  });
});
