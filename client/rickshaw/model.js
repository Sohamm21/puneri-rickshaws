import * as THREE from 'three';
import { RICKSHAW } from '../../shared/config.js';
import { createBody } from './body.js';
import { createGroundShadow, createNumberPlate } from './decals.js';
import { createDriver } from './driver.js';
import { createRickshawMaterials } from './materials.js';
import { createMudguard, createWheel } from './wheels.js';

const FRONT_WHEEL_Z = -RICKSHAW.wheelbase / 2;
const REAR_WHEEL_Z = RICKSHAW.wheelbase / 2;
const REAR_WHEEL_X = 0.55;
const FRONT_WHEEL_TURN = 0.5;
const FRONT_CONTACT = new THREE.Vector3(0, 0, FRONT_WHEEL_Z);

function createWheelMount(materials, x, z) {
  const mount = new THREE.Group();
  mount.position.set(x, RICKSHAW.wheelRadius, z);
  const wheel = createWheel(materials);
  mount.add(wheel);
  return { mount, wheel };
}

export function createRickshawModel() {
  const materials = createRickshawMaterials();
  const front = createWheelMount(materials, 0, FRONT_WHEEL_Z);
  const rearLeft = createWheelMount(materials, -REAR_WHEEL_X, REAR_WHEEL_Z);
  const rearRight = createWheelMount(materials, REAR_WHEEL_X, REAR_WHEEL_Z);
  const wheels = [front, rearLeft, rearRight];
  front.mount.add(createMudguard(materials));

  const chassis = new THREE.Group();
  chassis.add(
    createBody(materials),
    createDriver(),
    createNumberPlate('MH 12 PR 0000'),
    ...wheels.map(({ mount }) => mount)
  );

  // The shadow sits outside the chassis so it stays flat on the road during a tilt.
  const root = new THREE.Group();
  root.add(createGroundShadow(), chassis);

  const tiltAxis = new THREE.Vector3();

  // Rolls about the line from the front wheel to the outer rear wheel, so both stay on the road.
  function applyTilt(tilt) {
    tiltAxis.set(Math.sign(tilt) * REAR_WHEEL_X, 0, RICKSHAW.wheelbase).normalize();
    chassis.quaternion.setFromAxisAngle(tiltAxis, -tilt);
    chassis.position
      .copy(FRONT_CONTACT)
      .applyQuaternion(chassis.quaternion)
      .negate()
      .add(FRONT_CONTACT);
  }

  function update(state, dt) {
    root.position.set(state.x, state.y, state.z);
    root.rotation.y = state.yaw;
    applyTilt(state.tilt);
    front.mount.rotation.y = state.steer * FRONT_WHEEL_TURN;
    for (const { wheel } of wheels) {
      wheel.rotation.x -= (state.speed / RICKSHAW.wheelRadius) * dt;
    }
  }

  return { root, update };
}
