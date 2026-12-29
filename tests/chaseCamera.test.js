import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { createChaseCamera } from '../client/world/chaseCamera.js';
import { BIKE, CAMERA } from '../shared/config.js';

const NO_INPUT = { isDragging: false, dragX: 0, dragY: 0, scroll: 0 };
const PARKED = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const DRIVING = { ...PARKED, speed: 10 };
const HALF_TURN = Math.PI / CAMERA.dragSensitivity;

describe('chase camera', () => {
  let camera;
  let chaseCamera;

  beforeEach(() => {
    camera = new PerspectiveCamera();
    chaseCamera = createChaseCamera(camera);
  });

  function run(target, seconds) {
    for (let i = 0; i < seconds * 60; i++) chaseCamera.update(target, NO_INPUT, 1 / 60);
  }

  function drag(target, movement) {
    chaseCamera.update(target, { ...NO_INPUT, isDragging: true, ...movement }, 1 / 60);
  }

  it('starts behind the rickshaw', () => {
    run(PARKED, 0.1);
    expect(camera.position.z).toBeGreaterThan(5);
    expect(camera.position.x).toBeCloseTo(0);
  });

  it('stands closer on a phone, behind an auto and behind a bike', () => {
    const near = createChaseCamera(camera, 0, CAMERA.phoneFrame);
    near.update(PARKED, NO_INPUT, 1 / 60);
    const flatShare =
      Math.cos(CAMERA.pitch * CAMERA.phoneFrame.pitchShare) *
      CAMERA.phoneFrame.distanceShare;
    expect(camera.position.z).toBeCloseTo(CAMERA.distance * flatShare);

    const bikeView = { ...CAMERA, ...BIKE.camera };
    near.setView(bikeView);
    near.update(PARKED, NO_INPUT, 1 / 60);
    expect(camera.position.z).toBeLessThan(
      bikeView.distance * CAMERA.phoneFrame.distanceShare
    );
  });

  it('moves in when a building is close behind', () => {
    const wallDistance = 5;
    for (let i = 0; i < 60; i++) {
      chaseCamera.update(PARKED, NO_INPUT, 1 / 60, () => wallDistance);
    }
    expect(camera.position.z).toBeGreaterThan(2);
    expect(camera.position.z).toBeLessThan(wallDistance);
  });

  it('orbits to the front and stays there while parked', () => {
    drag(PARKED, { dragX: HALF_TURN });
    run(PARKED, 10);
    expect(camera.position.z).toBeLessThan(-5);
  });

  it('returns behind once driving, but not during a drag', () => {
    drag(DRIVING, { dragX: HALF_TURN });
    for (let i = 0; i < 300; i++) drag(DRIVING, {});
    expect(camera.position.z).toBeLessThan(-5);

    run(DRIVING, CAMERA.returnDelay + 4);
    expect(camera.position.z).toBeGreaterThan(5);
  });

  it.each([
    ['an auto', CAMERA],
    ['a bike', { ...CAMERA, ...BIKE.camera }]
  ])(
    'keeps %s where it is in the picture when the player starts to look around',
    (name, view) => {
      chaseCamera.setView(view);
      const getSpot = ({ x, y, z }) => {
        camera.updateMatrixWorld();
        return new Vector3(x, y + 1, z).project(camera);
      };
      run(PARKED, 1);
      const usual = getSpot(PARKED);
      for (let i = 0; i < 240; i++) {
        drag(PARKED, { dragX: 3 });
        const { x, y } = getSpot(PARKED);
        expect(Math.hypot(x - usual.x, y - usual.y)).toBeLessThan(0.01);
      }
    }
  );

  it('never goes below the road or past the zoom limits', () => {
    drag(PARKED, { dragY: -10000, scroll: 100000 });
    expect(camera.position.y).toBeGreaterThan(0.5);
    expect(camera.position.length()).toBeLessThan(CAMERA.maxDistance + 1);

    drag(PARKED, { dragY: 10000, scroll: -100000 });
    expect(camera.position.y).toBeLessThan(CAMERA.minDistance + CAMERA.lookHeight + 0.01);
  });
});
