import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDriverCamera } from '../client/world/driverCamera.js';
import { DRIVER_CAMERA } from '../shared/config.js';

const EYES = new Vector3(1, 1.5, 2);
const STILL = { yaw: 0, tilt: 0, speed: 0 };
const DRIVING = { ...STILL, speed: 8 };
const NO_BUMP = { pitch: 0, roll: 0 };
const NO_INPUT = { isDragging: false, dragX: 0, dragY: 0 };

describe('driver camera', () => {
  let camera;
  let driverCamera;

  beforeEach(() => {
    camera = new PerspectiveCamera();
    driverCamera = createDriverCamera(camera);
  });

  const look = (state, input = NO_INPUT) => {
    driverCamera.update(EYES, state, NO_BUMP, input, 1 / 60);
    return camera.getWorldDirection(new Vector3());
  };

  it('looks where the rickshaw is going, from the eyes', () => {
    expect(look(STILL).z).toBeLessThan(-0.95);
    expect(look({ ...STILL, yaw: Math.PI / 2 }).x).toBeLessThan(-0.95);
    expect(camera.position).toEqual(EYES);
  });

  it('leans less than the rickshaw', () => {
    look({ ...STILL, tilt: 0.4 });
    expect(Math.abs(camera.rotation.z)).toBeGreaterThan(0);
    expect(Math.abs(camera.rotation.z)).toBeLessThan(0.4 * 0.6);
  });

  it('never turns the head further than a neck can', () => {
    look(STILL, { isDragging: true, dragX: 1e5, dragY: 1e5 });
    expect(camera.rotation.y).toBeCloseTo(DRIVER_CAMERA.mostYaw);
    expect(camera.rotation.x).toBeLessThanOrEqual(DRIVER_CAMERA.mostPitch);
  });

  it('looks back at the road while driving, but not while parked', () => {
    look(STILL, { ...NO_INPUT, isDragging: true, dragX: 200 });
    for (let i = 0; i < 300; i++) look(STILL);
    expect(camera.rotation.y).toBeGreaterThan(0.3);
    for (let i = 0; i < 300; i++) look(DRIVING);
    expect(camera.rotation.y).toBeCloseTo(0, 1);
  });
});
