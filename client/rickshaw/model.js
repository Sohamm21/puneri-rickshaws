import * as THREE from 'three';
import { RICKSHAW } from '../../shared/config.js';
import { createBody } from './body.js';
import { createPassengerSeat } from '../bike/passenger.js';
import { createContactShadow, drapeShadow } from '../world/contactShadow.js';
import { createCockpit } from './cockpit.js';
import { createDecals } from './decals.js';
import { createDriver } from './driver.js';
import { HANDLEBAR } from './handlebar.js';
import { createHornPress } from './hornPress.js';
import { createHeadlight } from './headlight.js';
import { createTailGlow } from '../world/tailGlow.js';
import { TAIL_LAMPS } from './rear.js';
import { createRickshawMaterials } from './materials.js';
import { createNumberPlates } from './numberPlates.js';
import { AUTO_SEAT } from './passengerPoses.js';
import { createFrontFork, createWheel } from './wheels.js';

const FRONT_WHEEL_Z = -RICKSHAW.wheelbase / 2;
const REAR_WHEEL_Z = RICKSHAW.wheelbase / 2;
const REAR_WHEEL_X = RICKSHAW.rearWheelX;
const FRONT_WHEEL_TURN = 0.5;
const FRONT_CONTACT = new THREE.Vector3(0, 0, FRONT_WHEEL_Z);

function createWheelMount(materials, x, z) {
  const mount = new THREE.Group();
  mount.position.set(x, RICKSHAW.wheelRadius, z);
  const wheel = createWheel(materials);
  mount.add(wheel);
  return { mount, wheel };
}

// The whole rickshaw. `driverDetail` is how finely its driver is made, as in personModel.js. Only one
// with a `close` driver has a cockpit and a seat for passengers, because nobody looks out of the others, and
// number plates, because rivalModel.js draws those of the others.
export function createRickshawModel({ driverDetail = 'close' } = {}) {
  const materials = createRickshawMaterials();
  const front = createWheelMount(materials, 0, FRONT_WHEEL_Z);
  const rearLeft = createWheelMount(materials, -REAR_WHEEL_X, REAR_WHEEL_Z);
  const rearRight = createWheelMount(materials, REAR_WHEEL_X, REAR_WHEEL_Z);
  const wheels = [front, rearLeft, rearRight];
  front.mount.add(createFrontFork(materials));

  const driver = createDriver(driverDetail);
  const headlight = createHeadlight();
  const tailGlow = createTailGlow(TAIL_LAMPS);
  const cockpit = driverDetail === 'close' ? createCockpit(materials) : null;
  const passenger =
    driverDetail === 'close' ? createPassengerSeat('near', AUTO_SEAT) : null;
  const plates = driverDetail === 'close' ? createNumberPlates() : null;
  const hornPress = createHornPress();
  let isSeenFromInside = false;
  const chassis = new THREE.Group();
  chassis.add(
    createBody(materials),
    driver.root,
    headlight.group,
    tailGlow.points,
    createDecals(),
    ...wheels.map(({ mount }) => mount)
  );

  if (cockpit) chassis.add(cockpit.group, passenger.root, plates.mesh);

  // The shadow sits outside the chassis so it stays flat on the road during a tilt.
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const suspension = new THREE.Group();
  suspension.add(chassis);
  const shadow = createContactShadow(2.1, 3.5, { strength: 0.6 });
  root.add(shadow, suspension);

  const tiltAxis = new THREE.Vector3();
  const mouthPlace = new THREE.Vector3();
  const eyesPlace = new THREE.Vector3();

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

  // `bump` comes from suspension.js, `bar` from handlebarShake.js, and `lean` is how far the driver
  // leans out, from 0 to 1.
  function update(state, { bump, bar, lean }, dt) {
    driver.setLean(lean);
    const { reach, press } = hornPress.update(dt);
    if (isSeenFromInside) {
      const barTurn = state.steer * HANDLEBAR.turn + bar.turn;
      driver.setHold({ ...HANDLEBAR, y: HANDLEBAR.y + bar.lift }, barTurn);
      driver.setThumb(reach);
      cockpit.update(state, { barTurn, barLift: bar.lift, press }, dt);
    }
    root.position.set(state.x, state.y, state.z);
    root.rotation.set(0, state.yaw, state.crossfall);
    drapeShadow(shadow, state);
    suspension.position.y = bump.lift;
    suspension.rotation.set(bump.pitch, 0, bump.roll);
    front.mount.position.y = RICKSHAW.wheelRadius + bump.wheels.front;
    rearLeft.mount.position.y = RICKSHAW.wheelRadius + bump.wheels.rearLeft;
    rearRight.mount.position.y = RICKSHAW.wheelRadius + bump.wheels.rearRight;
    applyTilt(state.tilt);
    tailGlow.update(state.speed, dt);
    front.mount.rotation.y = state.steer * FRONT_WHEEL_TURN;
    for (const { wheel } of wheels) {
      wheel.rotation.x -= (state.speed / RICKSHAW.wheelRadius) * dt;
    }
  }

  // Where the driver's mouth is in the world, for spitting.
  function getMouth() {
    return driver.mouth.getWorldPosition(mouthPlace);
  }

  // Prepares the rickshaw for a camera in the driver's head: without the head, and with the cockpit.
  function showFromInside(isInside) {
    isSeenFromInside = isInside;
    driver.setHeadVisible(!isInside);
    driver.setHold(isInside ? HANDLEBAR : null);
    driver.setThumb(0);
    cockpit.setVisible(isInside);
  }

  // Where the driver looks from, in the world.
  function getEyes() {
    return driver.eyes.getWorldPosition(eyesPlace);
  }

  // Lights its lamps, from 0 by day to 1 at night.
  function setNightfall(amount) {
    headlight.setNightfall(amount);
    tailGlow.setNightfall(amount);
  }

  return {
    root,
    chassis,
    passenger,
    // Takes the passenger { kind, id } on board, or null for nobody.
    setPassenger: passenger?.show,
    // Paints a number of shared/numberPlates.js on its plates.
    setPlate: plates?.setPlate,
    wheels: wheels.map(({ wheel }) => wheel),
    update,
    getMouth,
    getEyes,
    pressHorn: hornPress.start,
    showFromInside,
    // How much soot the driver sees on the windscreen, from 0 to 1.
    setSoot: cockpit?.setSoot,
    setNightfall
  };
}
