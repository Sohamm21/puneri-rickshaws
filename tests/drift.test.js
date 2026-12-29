import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { REAR_AXLE } from '../client/bike/measures.js';
import { createBikeModel } from '../client/bike/model.js';
import { createDriving, getSteerAngle } from '../client/rickshaw/driving.js';
import { createChaseCamera } from '../client/world/chaseCamera.js';
import { createPhysicsWorld } from '../client/world/physics.js';
import { getSkidWheels } from '../client/world/skidMarks.js';
import { BIKE, MOVES, PHYSICS, RICKSHAW } from '../shared/config.js';
import { angleDifference } from '../shared/math.js';

const dt = PHYSICS.timestep;
const DEGREE = Math.PI / 180;
const NO_INPUT = { isDragging: false, dragX: 0, dragY: 0, scroll: 0 };

describe.each([
  ['rickshaw', RICKSHAW],
  ['bike', BIKE]
])('drifting with the handbrake: %s', (name, vehicle) => {
  let world;
  let driving;

  beforeEach(async () => {
    world = await createPhysicsWorld();
    driving = createDriving(world, undefined, vehicle);
  });

  // The state after one step, with its speed over the ground and the angle of its slide.
  function step(controls) {
    driving.update({ throttle: 0, steer: 0, ...controls }, dt);
    world.step();
    const state = driving.getState();
    const { x, z } = driving.getVelocity();
    const slideAngle = Math.atan2(state.slip, state.speed) / DEGREE;
    const path = Math.atan2(-x, -z);
    return { ...state, ground: Math.hypot(x, z), slideAngle, path };
  }

  // Drives with the same controls for some seconds. Returns the state after each step.
  function drive(seconds, controls) {
    return Array.from({ length: Math.round(seconds / dt) }, () => step(controls));
  }

  function speedUp(speed) {
    while (driving.getState().speed < speed - 0.1) step({ throttle: 1 });
  }

  // How far the way it travels turned from the first to the last of these states, in degrees.
  function getPathTurn(states) {
    const turns = states
      .slice(1)
      .map(({ path }, i) => angleDifference(states[i].path, path));
    return turns.reduce((sum, turn) => sum + turn, 0) / DEGREE;
  }

  // Brakes loose and swings round, from the speed that it has, until nose and path point back. Returns
  // how wide that was, how long it took and the last state.
  function turnBack(throttle) {
    const from = driving.getState();
    const sides = [from.x];
    let [nose, way, time, yaw, path] = [0, 0, 0, from.yaw, from.yaw];
    let state = from;
    while (Math.min(nose, way) < Math.PI && time < 4) {
      state = step({ throttle, steer: 1, brake: 1 });
      nose += angleDifference(yaw, state.yaw);
      way += angleDifference(path, state.path);
      ({ yaw, path } = state);
      sides.push(state.x);
      time += dt;
      expect(state.skid).toBeGreaterThan(time > 0.4 ? 0.15 : 0);
    }
    return { width: Math.max(...sides) - Math.min(...sides), time, nose, state };
  }

  it.each(
    [8, 10, 12, vehicle.usualSpeed, vehicle.maxSpeed].flatMap((speed) => [
      [speed, 1],
      [speed, 0]
    ])
  )('makes a U-turn on the road, from %d m/s with throttle %d', (speed, throttle) => {
    speedUp(speed);
    const isFast = speed > 12;
    const { width, time, nose, state } = turnBack(throttle);
    // At its very fastest it needs a little more room and time.
    const [fastRoom, fastTime] = speed > vehicle.usualSpeed ? [12.5, 2.8] : [11, 2.6];
    expect(width).toBeLessThan(isFast ? fastRoom : 9);
    expect(time).toBeLessThan(isFast ? fastTime : 2.1);
    expect(state.ground).toBeGreaterThan(3);
    // It drives off at once, without spinning on.
    const after = drive(0.6, { throttle: 1 });
    expect(after.at(-1).ground).toBeGreaterThan(5);
    expect(Math.abs(after.at(-1).slideAngle)).toBeLessThan(6);
    const further = angleDifference(state.yaw, after.at(-1).yaw);
    expect(nose + further).toBeLessThan(230 * DEGREE);
  });

  it.each([8, 10, 12, 14])(
    'drifts round a corner with a short pull, from %i m/s',
    (speed) => {
      speedUp(speed);
      const states = drive(0.65, { throttle: 1, steer: 1, brake: 1 });
      const { slideAngle, skid, ground } = states.at(-1);
      expect(slideAngle).toBeGreaterThan(15);
      expect(slideAngle).toBeLessThan(45);
      expect(skid).toBeGreaterThan(0.5);
      expect(ground).toBeGreaterThan(speed * 0.6);
      const { yaw, speed: later } = drive(1, { throttle: 1 }).at(-1);
      expect(yaw).toBeGreaterThan(50 * DEGREE);
      expect(yaw).toBeLessThan(100 * DEGREE);
      expect(later).toBeGreaterThan(speed * 0.9);
    }
  );

  it('keeps the view calm in a U-turn, and lets it come round', () => {
    speedUp(12);
    const camera = new PerspectiveCamera();
    const chaseCamera = createChaseCamera(camera);
    const direction = new Vector3();
    let lastYaw = 0;
    const states = [
      ...drive(2, { throttle: 1, steer: 1, brake: 1 }),
      ...drive(1.5, { throttle: 1 })
    ];
    for (const state of states) {
      chaseCamera.update(state, NO_INPUT, dt);
      camera.getWorldDirection(direction);
      const yaw = Math.atan2(-direction.x, -direction.z);
      expect(Math.abs(angleDifference(lastYaw, yaw)) / dt).toBeLessThan(125 * DEGREE);
      expect(Math.abs(angleDifference(yaw, state.yaw))).toBeLessThan(90 * DEGREE);
      lastYaw = yaw;
    }
    const behind = angleDifference(lastYaw, states.at(-1).yaw);
    expect(Math.abs(behind)).toBeLessThan(15 * DEGREE);
  });

  it('keeps rolling however long the handbrake is held', () => {
    speedUp(12);
    for (const { ground } of drive(5, { throttle: 1, steer: 1, brake: 1 }))
      expect(ground).toBeGreaterThan(3.5);
  });

  it('turns tighter than steering alone, and less with less steering', () => {
    const getRadius = (controls) => {
      driving.returnToStart();
      speedUp(12);
      const states = drive(1.6, controls).slice(48);
      const metres = states.reduce((sum, { ground }) => sum + ground * dt, 0);
      return metres / (getPathTurn(states) * DEGREE);
    };
    const full = getRadius({ throttle: 1, steer: 1, brake: 1 });
    expect(full).toBeLessThan(getRadius({ throttle: 1, steer: 1 }) * 0.8);
    expect(full).toBeLessThan(getRadius({ throttle: 1, steer: 0.5, brake: 1 }));
  });

  it('loses some speed without the throttle, but does not stop', () => {
    speedUp(12);
    const { ground } = drive(1, { steer: 1, brake: 1 }).at(-1);
    expect(ground).toBeGreaterThan(12 * 0.4);
    expect(ground).toBeLessThan(12 * 0.8);
  });

  it('slides to the right just as it does to the left', () => {
    speedUp(12);
    const left = drive(1, { steer: 1, brake: 1 }).at(-1);
    driving.returnToStart();
    speedUp(12);
    const right = drive(1, { steer: -1, brake: 1 }).at(-1);
    expect(right.yaw).toBeCloseTo(-left.yaw, 3);
    expect(right.slip).toBeCloseTo(-left.slip, 3);
  });

  it('swings over to the other side by steering against it', () => {
    speedUp(12);
    drive(0.5, { throttle: 1, steer: 1, brake: 1 });
    const states = drive(1, { throttle: 1, steer: -1, brake: 1 });
    expect(states[30].slideAngle).toBeLessThan(5);
    expect(states.at(-1).slideAngle).toBeLessThan(-10);
    expect(states.at(-1).slideAngle).toBeGreaterThan(-50);
  });

  it('grips again smoothly once the handbrake is let go', () => {
    speedUp(14);
    const last = drive(0.6, { throttle: 1, steer: 1, brake: 1 }).slice(-2);
    const after = drive(1, { throttle: 1 });
    const turns = [...last, ...after].map(({ yaw }, i, all) =>
      i ? (yaw - all[i - 1].yaw) / dt : 0
    );
    // Less than 28 degrees a second more or less from one step to the next.
    for (let i = 2; i < turns.length; i++) {
      expect(Math.abs(turns[i] - turns[i - 1])).toBeLessThan(28 * DEGREE);
    }
    expect(Math.abs(after[24].slideAngle)).toBeLessThan(10);
    expect(after[24].ground).toBeGreaterThan(last[1].ground * 0.95);
    expect(after.at(-1).yaw - last[1].yaw).toBeLessThan(20 * DEGREE);
    expect(after.at(-1).skid).toBe(0);
  });

  it('gains no speed without the throttle, however it is steered', () => {
    for (const seconds of [0.1, 0.25, 0.5]) {
      driving.returnToStart();
      speedUp(14);
      let { ground } = step({});
      for (let i = 0; i < 12; i++) {
        const steer = i % 2 ? 1 : -1;
        const brake = i % 3 === 2 ? 0 : 1;
        for (const state of drive(seconds, { steer, brake })) {
          expect(state.ground).toBeLessThan(ground + 0.005);
          ground = state.ground;
        }
      }
    }
  });

  it('stays below the speed that the server allows', () => {
    speedUp(vehicle.maxSpeed);
    for (let i = 0; i < 20; i++) {
      const controls = { throttle: 1, steer: i % 4 < 2 ? 1 : -1, brake: i % 2 };
      for (const { ground } of drive(0.4, controls)) {
        expect(ground).toBeLessThan(vehicle.maxSpeed * 1.05);
        expect(ground).toBeLessThan(RICKSHAW.maxSpeed * MOVES.speedSlack);
      }
    }
  });

  it('stops straight and firmly, with the locked wheels sliding', () => {
    speedUp(12);
    const start = driving.getState().z;
    const states = drive(2, { brake: 1 });
    expect(states[30].skid).toBeGreaterThan(0.7);
    const last = states.at(-1);
    expect(last.ground).toBeLessThan(0.01);
    expect(last.skid).toBe(0);
    expect(last.x).toBeCloseTo(0, 2);
    expect(last.yaw).toBeCloseTo(0, 2);
    expect(start - last.z).toBeLessThan(10);
  });

  it('stands still on the handbrake, also with the steering turned', () => {
    speedUp(6);
    drive(2.5, { steer: 1, brake: 1 });
    const { x, z, yaw } = driving.getState();
    const later = drive(2, { throttle: 1, steer: -1, brake: 1 }).at(-1);
    expect(Math.hypot(later.x - x, later.z - z)).toBeLessThan(0.01);
    expect(later.yaw).toBeCloseTo(yaw, 2);
  });

  it('does not skid in normal driving', () => {
    const states = [1, -1].flatMap((steer) => drive(2, { throttle: 1, steer }));
    for (const { skid } of [...states, ...drive(1, { throttle: -1 })]) {
      expect(skid).toBe(0);
    }
  });

  it('leans no further than it may', () => {
    speedUp(14);
    const slide = [1, -1, 1].flatMap((steer) => drive(0.5, { steer, brake: 1 }));
    const most = vehicle.drift.lean?.most ?? 0.175;
    for (const { tilt } of slide) expect(Math.abs(tilt)).toBeLessThan(most);
  });

  it('turns the view no faster than the way it travels, and less than the nose', () => {
    speedUp(14);
    const camera = new PerspectiveCamera();
    const chaseCamera = createChaseCamera(camera);
    const direction = new Vector3();
    let lastYaw = 0;
    let fastest = 0;
    let fastestPath = 0;
    let fastestNose = 0;
    let before = driving.getState();
    let pathBefore = 0;
    for (const state of drive(1.6, { throttle: 1, steer: 1, brake: 1 })) {
      chaseCamera.update(state, NO_INPUT, dt);
      camera.getWorldDirection(direction);
      const yaw = Math.atan2(-direction.x, -direction.z);
      fastest = Math.max(fastest, Math.abs(yaw - lastYaw) / dt);
      lastYaw = yaw;
      fastestPath = Math.max(fastestPath, (state.path - pathBefore) / dt);
      fastestNose = Math.max(fastestNose, (state.yaw - before.yaw) / dt);
      pathBefore = state.path;
      before = state;
    }
    expect(lastYaw).toBeGreaterThan(0);
    expect(lastYaw).toBeLessThan(driving.getState().yaw);
    expect(fastest).toBeLessThan(fastestPath * 1.05);
    expect(fastest).toBeLessThan(fastestNose * 0.8);
  });
});

describe('the tail slide of a bike', () => {
  let world;
  let bike;

  beforeEach(async () => {
    world = await createPhysicsWorld();
    bike = createDriving(world, undefined, BIKE);
    while (bike.getState().speed < 12) step({ throttle: 1 });
  });
  afterAll(() => vi.unstubAllGlobals());

  // The state after one step, with how fast it turns and what pushes it to its left.
  function step(controls) {
    const before = bike.getState();
    const from = bike.getVelocity();
    bike.update({ throttle: 0, steer: 0, ...controls }, dt);
    world.step();
    const state = bike.getState();
    const to = bike.getVelocity();
    const push =
      (-(to.x - from.x) * Math.cos(state.yaw) + (to.z - from.z) * Math.sin(state.yaw)) /
      dt;
    const yawRate = angleDifference(before.yaw, state.yaw) / dt;
    return { ...state, yawRate, push, ground: Math.hypot(to.x, to.z) };
  }

  const drive = (seconds, controls) =>
    Array.from({ length: Math.round(seconds / dt) }, () => step(controls));
  const slideLeft = (seconds) => drive(seconds, { throttle: 1, steer: 1, brake: 1 });

  // How far the drawn front wheel points away from the way it moves over the road, in degrees.
  function getFrontSlip({ slip, speed, steer, yawRate }) {
    const across = slip - (yawRate * BIKE.wheelbase) / 2;
    const angle = steer * getSteerAngle(speed, BIKE);
    return Math.abs(Math.atan2(across, speed) + angle) / DEGREE;
  }

  it('rolls on its front wheel, turned against the bend, while the rear steps out', () => {
    for (const state of slideLeft(2).slice(40, 60)) {
      expect(state.steer).toBeLessThan(0);
      expect(getFrontSlip(state)).toBeLessThan(17);
      // The point that does not go sideways is ahead of the middle, near the front or beyond it.
      expect(state.slip / state.yawRate).toBeGreaterThan(BIKE.wheelbase / 2);
      expect(Math.abs(state.steer * getSteerAngle(state.speed, BIKE))).toBeLessThan(
        BIKE.drift.mostSteerAngle + 0.01
      );
    }
  });

  it('leans into the bend about as far as the push of the tyres needs', () => {
    for (const { tilt, push } of slideLeft(2).slice(40)) {
      const needed = Math.atan(push / -PHYSICS.gravity);
      expect(tilt).toBeLessThan(-0.55);
      expect(Math.abs(-tilt - needed)).toBeLessThan(13 * DEGREE);
    }
  });

  it('scrubs off speed with the throttle open', () => {
    const { ground } = slideLeft(2).at(-1);
    expect(ground).toBeGreaterThan(3);
    expect(ground).toBeLessThan(12 * 0.5);
  });

  it('is caught without a snap, and stands up without a jump', () => {
    const states = [...slideLeft(1), ...drive(1, { throttle: 1 })];
    for (let i = 60; i < states.length; i++) {
      expect(Math.abs(states[i].push)).toBeLessThan(18);
      expect(Math.abs(states[i].tilt - states[i - 1].tilt)).toBeLessThan(4 * DEGREE);
    }
    expect(states.at(-1).tilt).toBeCloseTo(0, 1);
  });

  it('keeps both tyres on the road however far it leans, with the mark below the rear', () => {
    const context = new Proxy(
      {},
      { get: () => () => ({ addColorStop() {} }), set: () => true }
    );
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    const model = createBikeModel();
    const { most } = BIKE.drift.lean;
    for (const lean of [-most, -most / 2, 0, most / 2, most]) {
      model.update({ lean, speed: 10 });
      model.root.updateMatrixWorld(true);
      for (const wheel of model.wheels) {
        const { min } = new Box3().setFromObject(wheel, true);
        expect(min.y).toBeLessThan(0.005);
        expect(min.y).toBeGreaterThan(-0.03);
      }
    }
    const [mark] = getSkidWheels({ x: 0, z: 0, yaw: 0 }, BIKE);
    expect(Math.abs(mark.z - REAR_AXLE.z)).toBeLessThan(0.05);
  });
});
