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
    'keeps %s in the middle from every side while the player looks around',
    (name, view) => {
      chaseCamera.setView(view);
      // Where the middle of the vehicle is in the picture, from -1 to 1.
      const getSpot = ({ x, y, z }) => {
        camera.updateMatrixWorld();
        return new Vector3(x, y + CAMERA.centreHeight, z).project(camera);
      };
      const place = { ...DRIVING };
      for (const movement of [{ dragX: 3 }, { dragY: 2 }, { dragX: -4, dragY: -1 }]) {
        for (let i = 0; i < 240; i++) {
          place.x += 0.05;
          place.z -= 0.15;
          drag(place, movement);
          if (i < 60) continue;
          const { x, y } = getSpot(place);
          expect(Math.hypot(x, y)).toBeLessThan(0.02);
        }
      }
      // The road ahead is what counts again once they drive on.
      run(place, CAMERA.returnDelay + 4);
      expect(getSpot(place).y).toBeLessThan(-0.1);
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
