import { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createFeet, wantsFeetDown } from '../client/bike/feet.js';
import { createBikeModel } from '../client/bike/model.js';
import { toPlace } from '../client/bike/remount.js';
import { BIKE, PHYSICS } from '../shared/config.js';
import { moveTowards } from '../shared/math.js';

const dt = PHYSICS.timestep;
const REVERSE = -BIKE.maxReverseSpeed;
// The tightest curve in reverse, in radians a second.
const TIGHTEST = (BIKE.maxReverseSpeed * Math.tan(BIKE.steerAngleSlow)) / BIKE.wheelbase;

// Rides through `parts` { target, change, time, turn }: the speed goes to `target` by `change` a second,
// and the bike turns by `turn` radians a second. `follow` gets the bike { x, z, yaw, speed, lean }
// after each frame, and what it returns is listed.
function ride(parts, follow, speed = 0) {
  const bike = { x: 3, z: -5, yaw: 0.6, speed, lean: 0 };
  const frames = [];
  for (const { target, change = 10, time, turn = 0 } of parts) {
    for (let i = 0; i < time / dt; i++) {
      bike.speed = moveTowards(bike.speed, target, change * dt);
      bike.yaw += turn * dt;
      bike.x -= Math.sin(bike.yaw) * bike.speed * dt;
      bike.z -= Math.cos(bike.yaw) * bike.speed * dt;
      frames.push(follow({ ...bike }));
    }
  }
  return frames;
}

// The same with only the places of the feet.
function rideFeet(parts, speed) {
  const feet = createFeet();
  return ride(parts, (bike) => ({ bike, feet: feet.update(bike, dt) }), speed);
}

describe('the feet of the rider', () => {
  it('stay on the pegs while he drives, also when he brakes for a moment', () => {
    const frames = rideFeet(
      [
        { target: 10, time: 1 },
        { target: 7, time: 0.3 },
        { target: 10, time: 1 }
      ],
      10
    );
    expect(frames.every(({ feet }) => feet.every(({ down }) => down === 0))).toBe(true);
  });

  it.each([2.5, 10])('come down just before he stops, braking by %s', (change) => {
    const frames = rideFeet([{ target: 0, change, time: 5 }], 8);
    const stopped = frames.findIndex(({ bike }) => bike.speed === 0);
    const touched = frames.findIndex(({ feet }) => feet.some(({ down }) => down === 1));
    expect(touched).toBeLessThanOrEqual(stopped);
    expect((stopped - touched) * dt).toBeLessThan(0.6);
    expect(frames.at(-1).feet.every(({ down }) => down === 1)).toBe(true);
  });

  it('go up one after the other as he pulls away', () => {
    const frames = rideFeet([
      { target: 0, time: 1 },
      { target: 12, change: 8, time: 1.5 }
    ]);
    const up = [0, 1].map((i) => frames.findLastIndex(({ feet }) => feet[i].down === 1));
    expect(up[0]).toBeGreaterThan(up[1]);
    expect(frames.at(-1).feet.every(({ down }) => down === 0)).toBe(true);
  });

  it.each([0, TIGHTEST])('push him back without sliding, turning by %s', (turn) => {
    const frames = rideFeet([
      { target: 0, time: 1 },
      { target: REVERSE, change: 5, time: 5, turn }
    ]);
    const counts = [0, 0];
    for (const [i, { bike, feet }] of frames.entries()) {
      if (i < 1 / dt) continue;
      expect(feet.some(({ lift }) => lift === 0)).toBe(true);
      for (const [j, foot] of feet.entries()) {
        const last = frames[i - 1].feet[j];
        if (last.lift === 0 && foot.lift === 0) {
          expect([foot.x, foot.z, foot.yaw]).toEqual([last.x, last.z, last.yaw]);
        }
        if (last.lift === 0 && foot.lift > 0) counts[j]++;
        const { right, back } = toPlace(bike, foot);
        expect(Math.sign(right)).toBe(foot.side);
        expect(Math.abs(right)).toBeGreaterThan(0.24);
        expect(Math.abs(back - BIKE.feet.back.pushing)).toBeLessThan(0.4);
      }
    }
    expect(Math.min(...counts)).toBeGreaterThan(5);
    expect(Math.abs(counts[0] - counts[1])).toBeLessThanOrEqual(1);
  });

  it('never jump, whatever he does next', () => {
    const speeds = [2, 0, 3, -2.5, 4, 0, -1, 1, 0, 6, 0.4, -2.5, 0];
    const frames = rideFeet(
      speeds.map((target, i) => ({ target, time: 0.15 + (i % 4) * 0.12 }))
    );
    for (let i = 1; i < frames.length; i++) {
      for (const [j, foot] of frames[i].feet.entries()) {
        const now = toPlace(frames[i].bike, foot);
        const last = toPlace(frames[i - 1].bike, frames[i - 1].feet[j]);
        const step = Math.hypot(now.right - last.right, now.back - last.back);
        expect(step).toBeLessThan(9 * dt);
      }
    }
  });

  it('stay up in a slide', () => {
    const slide = { speed: 3, slowing: 9, lean: 0.6 };
    expect(wantsFeetDown(false, slide)).toBe(false);
    expect(wantsFeetDown(false, { ...slide, lean: 0 })).toBe(true);
  });
});

describe('the legs of the rider', () => {
  const context = new Proxy(
    {},
    { get: () => () => ({ addColorStop() {} }), set: () => true }
  );
  beforeAll(() =>
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  );
  afterAll(() => vi.unstubAllGlobals());

  // The lowest places of the shoes in the world, left and right, over a road at `getHeight`.
  function getSoles(model, getHeight) {
    const { body } = model.rider;
    const { limb, rest } = body.geometry.attributes;
    model.root.updateMatrixWorld(true);
    body.skeleton.update();
    const lowest = [Infinity, Infinity];
    for (let i = 0; i < rest.count; i++) {
      if (limb.getW(i) > 0 || limb.getX(i) === 0 || rest.getY(i) > 0.05) continue;
      const { x, y, z } = body.localToWorld(body.getVertexPosition(i, new Vector3()));
      const side = rest.getX(i) < 0 ? 0 : 1;
      lowest[side] = Math.min(lowest[side], y - getHeight(x, z));
    }
    return lowest;
  }

  it.each([
    ['a flat road', () => 0],
    ['a slope', (x, z) => 0.05 * x + 0.04 * z],
    ['the edge of a footpath', (x) => (x > 3.1 ? 0.12 : 0)]
  ])('stand on %s with both soles', (name, getHeight) => {
    const model = createBikeModel({ getGroundHeight: getHeight });
    ride([{ target: 0, time: 1.5 }], (bike) =>
      model.update(
        { ...bike, y: getHeight(bike.x, bike.z), lean: BIKE.lean.standing },
        {},
        dt
      )
    );
    for (const height of getSoles(model, getHeight)) {
      expect(height).toBeGreaterThan(-0.015);
      expect(height).toBeLessThan(0.02);
    }
  });

  it('never put a shoe into the road or far above it in reverse', () => {
    const model = createBikeModel({ getGroundHeight: () => 0 });
    const frames = ride(
      [
        { target: 0, time: 1 },
        { target: REVERSE, change: 5, time: 3, turn: TIGHTEST }
      ],
      (bike) => {
        model.update(bike, {}, dt);
        return getSoles(model, () => 0);
      }
    );
    for (const heights of frames.slice(1 / dt)) {
      expect(Math.min(...heights)).toBeLessThan(0.03);
      for (const height of heights) {
        expect(height).toBeGreaterThan(-0.015);
        expect(height).toBeLessThan(0.16);
      }
    }
  });
});
