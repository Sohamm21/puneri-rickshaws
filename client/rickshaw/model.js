import * as THREE from 'three';
import { RICKSHAW } from '../../shared/config.js';
import { createBody } from './body.js';
import { createContactShadow } from '../world/contactShadow.js';
import { weatherMaterial } from '../world/weathering.js';
import { createNumberPlate } from './decals.js';
import { createDriver } from './driver.js';
import { createHeadlight } from './headlight.js';
import { createRickshawMaterials } from './materials.js';
import { createMudguard, createWheel } from './wheels.js';

const FRONT_WHEEL_Z = -RICKSHAW.wheelbase / 2;
const REAR_WHEEL_Z = RICKSHAW.wheelbase / 2;
const REAR_WHEEL_X = RICKSHAW.rearWheelX;
const FRONT_WHEEL_TURN = 0.5;
// A little road dust on the black body only. The hood stays plain.
const PAINT_WEAR = { grime: 0.22, splash: 0.35, bump: 0.004, movesWithObject: true };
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
  weatherMaterial(materials.paint, PAINT_WEAR);
  const front = createWheelMount(materials, 0, FRONT_WHEEL_Z);
  const rearLeft = createWheelMount(materials, -REAR_WHEEL_X, REAR_WHEEL_Z);
  const rearRight = createWheelMount(materials, REAR_WHEEL_X, REAR_WHEEL_Z);
  const wheels = [front, rearLeft, rearRight];
  front.mount.add(createMudguard(materials));

  const driver = createDriver();
  const headlight = createHeadlight();
  const chassis = new THREE.Group();
  chassis.add(
    createBody(materials),
    driver.root,
    headlight.group,
    createNumberPlate('MH 12 PR 0000'),
    ...wheels.map(({ mount }) => mount)
  );

  // The shadow sits outside the chassis so it stays flat on the road during a tilt.
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const suspension = new THREE.Group();
  suspension.add(chassis);
  root.add(createContactShadow(2.1, 3.5, { strength: 0.6 }), suspension);

  const tiltAxis = new THREE.Vector3();
  const mouthPlace = new THREE.Vector3();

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

  // `bump` comes from suspension.js, and `lean` is how far the driver leans out, from 0 to 1.
  function update(state, { bump, lean }, dt) {
    driver.setLean(lean);
    root.position.set(state.x, state.y, state.z);
    root.rotation.set(0, state.yaw, state.crossfall);
    suspension.position.y = bump.lift;
    suspension.rotation.set(bump.pitch, 0, bump.roll);
    front.mount.position.y = RICKSHAW.wheelRadius + bump.wheels.front;
    rearLeft.mount.position.y = RICKSHAW.wheelRadius + bump.wheels.rearLeft;
    rearRight.mount.position.y = RICKSHAW.wheelRadius + bump.wheels.rearRight;
    applyTilt(state.tilt);
    front.mount.rotation.y = state.steer * FRONT_WHEEL_TURN;
    for (const { wheel } of wheels) {
      wheel.rotation.x -= (state.speed / RICKSHAW.wheelRadius) * dt;
    }
  }

  // Where the driver's mouth is in the world, for spitting.
  function getMouth() {
    return driver.mouth.getWorldPosition(mouthPlace);
  }

  return { root, update, getMouth, setNightfall: headlight.setNightfall };
}
