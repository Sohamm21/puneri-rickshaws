import { Box3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createBikeModel } from '../client/bike/model.js';
import { fromPlace, toPlace } from '../client/bike/remount.js';
import { createRickshawModel } from '../client/rickshaw/model.js';
import { AUTO_SEAT } from '../client/rickshaw/passengerPoses.js';
import {
  createAlighting,
  createBoarding,
  findWayIn
} from '../client/world/passengers/boarding.js';
import { createTransfer } from '../client/world/passengers/transfer.js';
import { PASSENGERS } from '../shared/config.js';

const dt = 1 / 60;
const { boarding: BOARDING } = PASSENGERS;
const { door } = AUTO_SEAT;
const KERB = { x: -3, y: 0, z: 1, yaw: -Math.PI / 2, hand: 0.9 };
const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop() {} }), set: () => true }
);

// A vehicle that stands until it drives off at `leaveAt` seconds with 6 m/s² along -z.
const getVehicle = (time, leaveAt = Infinity) => {
  const gone = Math.max(0, time - leaveAt);
  return {
    x: 0,
    y: 0,
    z: -3 * gone ** 2,
    yaw: 0,
    speed: 6 * gone,
    steer: 0,
    tilt: 0,
    crossfall: 0
  };
};

describe('the way of somebody who gets on', () => {
  it('starts at the kerb and ends on the seat, by the door', () => {
    const boarding = createBoarding(KERB, door, -Math.PI / 2);
    let time = 0;
    let before = KERB;
    let atDoor = null;
    let now = { phase: 'walk' };
    for (; now.phase !== 'seated'; time += dt) {
      now = boarding.update(getVehicle(0), dt);
      const { place } = now;
      expect(Math.hypot(place.x - before.x, place.z - before.z) / dt).toBeLessThan(5.5);
      before = place;
      if (now.phase === 'climb') atDoor ??= place;
    }
    expect(time).toBeGreaterThan(1.3);
    expect(time).toBeLessThan(2.1);
    expect(atDoor.x).toBeCloseTo(door.right);
    expect(atDoor.z).toBeCloseTo(door.back);
  });

  it('is quicker when the vehicle drives off, and still ends at its door', () => {
    const boarding = createBoarding(KERB, door, -Math.PI / 2);
    let time = 0;
    let now = { phase: 'walk' };
    for (; now.phase !== 'seated'; time += dt) {
      const vehicle = getVehicle(time, 0.3);
      now = boarding.update(vehicle, dt);
      if (now.phase !== 'climb') continue;
      const seen = toPlace(vehicle, now.place);
      if (now.climbed < 0.1) expect(seen.right).toBeCloseTo(door.right, 1);
    }
    expect(time).toBeLessThan(1.4);
  });

  it('goes round behind the vehicle from its other side', () => {
    const way = findWayIn({ right: 3, back: 0 }, door);
    expect(way).toHaveLength(4);
    expect(way[1].back).toBe(BOARDING.corner.back);
    expect(way.at(-1)).toEqual(door);
  });
});

describe('the way of somebody who gets off', () => {
  // Gets off and returns how long that took and where the vehicle was for them.
  function leave(options, leaveAt) {
    const alighting = createAlighting({ outAt: 0.5, ...options });
    let time = 0;
    let now = { phase: 'wait' };
    const frames = [];
    for (; now.phase !== 'done'; time += dt) {
      now = alighting.update(getVehicle(time, leaveAt), dt);
      if (now.frame) frames.push(now.frame);
    }
    return { time, frames };
  }

  it('takes less time after a cancelled trip', () => {
    const paid = leave({ isCancelled: false });
    const cancelled = leave({ isCancelled: true });
    expect(paid.time).toBeGreaterThan(1.3);
    expect(paid.time).toBeLessThan(1.8);
    expect(cancelled.time).toBeLessThan(paid.time);
  });

  it('stays on the ground when the vehicle drives off', () => {
    const { frames } = leave({ isCancelled: false }, 0.8);
    expect(frames.at(-1)).toEqual(frames[0]);
  });

  it('stays on the seat until the vehicle stands', () => {
    const alighting = createAlighting({ isCancelled: true, outAt: 0.5 });
    const vehicle = { x: 0, z: 0, yaw: 0 };
    for (const speed of [9, 2, -2])
      for (let time = 0; time < 10; time += dt)
        expect(alighting.update({ ...vehicle, speed }, dt).phase).toBe('wait');
    expect(alighting.update({ ...vehicle, speed: 0 }, dt).phase).toBe('leave');
  });
});

describe.each(['auto', 'bike'])('a passenger of the %s', (vehicleKind) => {
  let model;
  const NO_BUMP = {
    lift: 0,
    pitch: 0,
    roll: 0,
    wheels: { front: 0, rear: 0, rearLeft: 0, rearRight: 0 }
  };
  const drawVehicle = (state) =>
    model.update(state, { bump: NO_BUMP, bar: { turn: 0, lift: 0 }, lean: 0 }, dt);

  beforeAll(() => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    model = vehicleKind === 'auto' ? createRickshawModel() : createBikeModel();
  });

  it.each(['kaku', 'office', 'tourist'])('is one %s who moves without a jump', (kind) => {
    const off = [];
    const transfer = createTransfer({
      getGroundHeight: () => 0,
      onOff: (person) => off.push(person)
    });
    const seat = model.passenger;
    let before = null;
    let fastest = 0;
    // Draws one frame and measures how far the joints have moved.
    function step(body) {
      drawVehicle(getVehicle(0));
      transfer.update(getVehicle(0), dt);
      const joints = body.mesh.children.map(({ position }) => position.clone());
      if (before)
        joints.forEach((joint, i) => {
          expect(joint.toArray().every(Number.isFinite)).toBe(true);
          fastest = Math.max(fastest, joint.distanceTo(before[i]) / dt);
        });
      before = joints;
    }
    const how = { takeFromKerb: () => KERB, isCancelled: false };
    transfer.show(model, { kind, id: 3 }, how);
    const body = seat.getSitting();
    for (let i = 0; i < 10; i++) step(body);
    expect(body.mesh.visible).toBe(true);
    transfer.group.updateMatrixWorld(true);
    const walking = new Box3().setFromObject(body.mesh, true);
    expect(walking.min.y).toBeGreaterThan(-0.03);
    expect(walking.min.y).toBeLessThan(0.05);
    for (let i = 0; i < 150; i++) step(body);
    expect(body.mesh.parent).toBe(seat.root);
    expect(seat.getSitting()).toBe(body);

    transfer.show(model, null, how);
    for (let i = 0; off.length === 0 && i < 200; i++) step(body);
    expect(off).toHaveLength(1);
    expect(off[0]).toMatchObject({ kind, id: 3 });
    const { x, z } = fromPlace({ x: 0, z: 0, yaw: 0 }, seat.place.door);
    expect(off[0].x).toBeCloseTo(x);
    expect(off[0].z).toBeCloseTo(z);
    expect(body.mesh.visible).toBe(false);
    // An arm or a foot swings quicker on the way to a bike, where they jog.
    expect(fastest).toBeLessThan(vehicleKind === 'bike' ? 23 : 14);
  });

  it('leaves somebody on the road whose trip is cancelled on the way to it', () => {
    const off = [];
    const transfer = createTransfer({
      getGroundHeight: () => 0,
      onOff: (person) => off.push(person)
    });
    const how = { takeFromKerb: () => KERB, isCancelled: true };
    transfer.show(model, { kind: 'office', id: 5 }, how);
    for (let i = 0; i < 15; i++) transfer.update(getVehicle(0), dt);
    transfer.show(model, null, how);
    expect(off).toHaveLength(1);
    expect(off[0].x).toBeGreaterThan(KERB.x);
    expect(off[0].x).toBeLessThan(model.passenger.place.door.right);
    expect(model.passenger.getSitting()).toBe(null);
  });

  it.each([
    [false, 9, true],
    [false, 0, true],
    [true, 9, false],
    [true, 0, true]
  ])(
    'holds it until they are off (cancelled %s at %i m/s: %s)',
    (isCancelled, speed, holds) => {
      const transfer = createTransfer({ getGroundHeight: () => 0, onOff() {} });
      const how = { takeFromKerb: () => null, isCancelled };
      transfer.show(model, { kind: 'tourist', id: 7 }, how);
      expect(transfer.isHolding()).toBe(false);
      transfer.show(model, null, how);
      drawVehicle(getVehicle(0));
      transfer.update({ ...getVehicle(0), speed }, dt);
      expect(transfer.isHolding()).toBe(holds);
      for (let time = 0; time < 1; time += dt) transfer.update(getVehicle(0), dt);
      expect(transfer.isHolding()).toBe(false);
      transfer.reset();
    }
  );

  it('takes them along when it drives off in the middle', () => {
    const transfer = createTransfer({ getGroundHeight: () => 0, onOff() {} });
    transfer.show(
      model,
      { kind: 'tourist', id: 6 },
      { takeFromKerb: () => KERB, isCancelled: false }
    );
    const body = model.passenger.getSitting();
    for (let time = 0; time < 1.8; time += dt) {
      drawVehicle(getVehicle(time, 0.8));
      transfer.update(getVehicle(time, 0.8), dt);
    }
    expect(body.mesh.parent).toBe(model.passenger.root);
    expect(body.mesh.visible).toBe(true);
    model.setPassenger(null);
  });
});
