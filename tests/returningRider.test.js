import { Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRide } from '../client/ride.js';
import { BIKE, PHYSICS } from '../shared/config.js';

const dt = PHYSICS.timestep;
const { downTime } = BIKE.fall;
const context = new Proxy(
  {},
  { get: () => () => ({ addColorStop() {} }), set: () => true }
);
const BUMP = { lift: 0, pitch: 0, roll: 0, wheels: { front: 0, rear: 0 } };
const walkers = [];
let ride;

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  ride = createRide('bike', {
    surfaceHeightAt: () => 0,
    ground: { getHoleDepth: () => 0, getBreakerHeight: () => 0 },
    onHit() {},
    onEngineStarted() {},
    getGroundHeight: () => 0,
    getFreeWay: (place, direction, reach) => reach,
    onPassengerUp: (person) => walkers.push(person)
  });
});
afterAll(() => vi.unstubAllGlobals());

// The rider's joints in the world, by the names of riderBody.js.
function getJoints() {
  const mesh = ride.thrown.group.getObjectByName('returningRider');
  const joints = mesh.children.filter(({ isBone }) => isBone);
  return joints.map(({ position }) => position.clone());
}

// Knocks the bike down to `side` at `speed`, and calls `look` after every frame until it stands.
function fallDown({ side, speed, yaw = 0.7 }, look) {
  ride.reset();
  const state = { x: 0, y: 0, z: 0, yaw, speed, steer: 0, tilt: 0 };
  const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const change = { x: right.x * side * 6, z: right.z * side * 6 };
  expect(ride.fall.hit(change, state)).toBe('fall');
  const velocity = { x: -Math.sin(yaw) * speed * 0.7, z: -Math.cos(yaw) * speed * 0.7 };
  const onward = { x: -Math.sin(yaw) * speed, z: -Math.cos(yaw) * speed };
  ride.thrown.throwOff(state, velocity, side, onward);
  for (let i = 0; ride.fall.isDown(); i++) {
    state.speed = Math.max(0, state.speed - BIKE.fall.sliding.slowing * dt);
    state.x -= Math.sin(yaw) * state.speed * dt;
    state.z -= Math.cos(yaw) * state.speed * dt;
    ride.fall.update(state.speed, dt);
    const pose = ride.fall.read(1);
    ride.draw(state, { bump: BUMP, bar: { turn: 0 }, pose }, dt);
    ride.thrown.update(state, pose, dt);
    if (ride.fall.isDown()) look(i * dt, getJoints(), state);
  }
}

describe('the rider who comes back', () => {
  it.each([
    [1, 0],
    [-1, 5],
    [1, 11],
    [-1, 17]
  ])('gets up without jumps after a fall to %i at %i m/s', (side, speed) => {
    let before = null;
    let highest = 0;
    let fastest = 0;
    fallDown({ side, speed }, (time, joints) => {
      for (const [i, joint] of joints.entries()) {
        expect(Number.isFinite(joint.x + joint.y + joint.z)).toBe(true);
        expect(joint.y).toBeGreaterThan(-0.02);
        if (!before) continue;
        fastest = Math.max(fastest, joint.distanceTo(before[i]) / dt);
      }
      if (time > 1.4 && time < 2) highest = Math.max(highest, joints[0].y);
      before = joints;
    });
    expect(fastest).toBeLessThan(22);
    expect(highest).toBeGreaterThan(0.8);
  });

  it('sits as the rider on the bike when that one takes over', () => {
    let last;
    fallDown({ side: 1, speed: 8 }, (time, joints) => {
      last = joints;
    });
    const { root, body } = ride.model.rider;
    expect(root.visible).toBe(true);
    root.updateWorldMatrix(true, true);
    const [, waist, neck] = body.skeleton.bones.map((bone) =>
      bone.getWorldPosition(new Vector3())
    );
    expect(last[0].distanceTo(waist)).toBeLessThan(0.05);
    expect(last[1].distanceTo(neck)).toBeLessThan(0.05);
  });

  it('is gone at once when the player leaves', () => {
    fallDown({ side: 1, speed: 8 }, () => {});
    const mesh = ride.thrown.group.getObjectByName('returningRider');
    ride.fall.reset();
    ride.thrown.update({ x: 0, y: 0, z: 0, yaw: 0 }, ride.fall.read(1), dt);
    expect(mesh.visible).toBe(false);
    expect(ride.fall.read(1).sinceFall).toBe(downTime);
    expect(ride.thrown.getFootprints()).toEqual([]);
  });
});

describe('the passenger of the bike', () => {
  const KAKU = { kind: 'kaku', id: 7 };
  const getMeshes = () => {
    const found = [];
    for (const root of [ride.model.root, ride.thrown.group]) {
      root.traverseVisible((object) => object.name === 'passenger' && found.push(object));
    }
    return found;
  };

  it.each(['kaku', 'office', 'tourist'])('sits on the seat behind him: %s', (kind) => {
    ride.reset();
    ride.model.setPassenger({ kind, id: 3 });
    const [mesh, ...others] = getMeshes();
    expect(others).toEqual([]);
    const bones = mesh.skeleton.bones.map(({ position }) => position);
    expect(bones[0].y).toBeCloseTo(0.95, 1);
    expect(bones[0].z).toBeCloseTo(0.6, 1);
    for (const { x, y } of bones) {
      expect(Number.isFinite(x)).toBe(true);
      expect(y).toBeGreaterThan(0.4);
    }
    ride.model.setPassenger(null);
    expect(getMeshes()).toEqual([]);
  });

  it('changes nothing when the same passenger is shown again', () => {
    ride.model.setPassenger(KAKU);
    const [{ geometry }] = getMeshes();
    const { version } = geometry.attributes.color;
    ride.model.setPassenger({ ...KAKU });
    expect(geometry.attributes.color.version).toBe(version);
  });

  it.each(['kaku', 'office', 'tourist'])('falls, gets up and walks off: %s', (kind) => {
    walkers.length = 0;
    ride.model.setPassenger(null);
    ride.model.setPassenger({ kind, id: 7 });
    let before = null;
    let fastest = 0;
    const look = () => {
      const [mesh] = getMeshes();
      if (!mesh) return;
      const bones = mesh.skeleton.bones.map(({ position }) => position.clone());
      for (const [i, bone] of bones.entries()) {
        expect(bone.y).toBeGreaterThan(-0.02);
        if (before) fastest = Math.max(fastest, bone.distanceTo(before[i]) / dt);
      }
      before = bones;
    };
    fallDown({ side: 1, speed: 9 }, look);
    // Their trip is over, and the bike is ridden on.
    ride.model.setPassenger(null);
    for (let i = 0; i < 60; i++) {
      ride.thrown.update({ x: 0, y: 0, z: 0, yaw: 0 }, ride.fall.read(1), dt);
      look();
    }
    expect(walkers).toHaveLength(1);
    expect(walkers[0]).toMatchObject({ kind, id: 7 });
    expect(getMeshes()).toEqual([]);
    expect(fastest).toBeLessThan(22);
    expect(before[0].y).toBeGreaterThan(0.8);
  });
});
