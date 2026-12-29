import * as THREE from 'three';
import { BIKE } from '../../shared/config.js';
import { createHornPress } from '../rickshaw/hornPress.js';
import { createContactShadow, drapeShadow } from '../world/contactShadow.js';
import { createGrabRail, createSeatAndTail, createTank, TANK } from './bodywork.js';
import { createBackfire } from './backfire.js';
import { createDisplay } from './display.js';
import { createCrashGuard, createEngine, createExhaust } from './engine.js';
import { createFeet, isOnPegs } from './feet.js';
import { createFillerCap } from './fillerCap.js';
import { createFrame, createRearEnd, createShocks } from './frame.js';
import { createCloseHandlebar, createHornButton } from './handlebar.js';
import { createHeadlamp } from './headlamp.js';
import { createTailGlow } from '../world/tailGlow.js';
import { createLabels } from './labels.js';
import { createRiderShift } from './lean.js';
import {
  FRONT_AXLE,
  REAR_AXLE,
  SILENCER_END,
  STEERING,
  SWINGARM_PIVOT,
  WHEEL_RADIUS,
  TAIL_LAMP
} from './measures.js';
import { createPainter } from './paint.js';
import { createPassengerSeat } from './passenger.js';
import { createRider, RIDER_VIEW_PITCH } from './rider.js';
import { createOutsideGrips, createSteering } from './steering.js';
import {
  createFrontWheel,
  createLowerFork,
  createRearWheel,
  createSwingarm
} from './wheels.js';

const NO_BUMP = { lift: 0, pitch: 0, roll: 0, wheels: { front: 0, rear: 0 } };
const FORK = new THREE.Vector3(0, Math.cos(STEERING.rake), Math.sin(STEERING.rake));

// A group that turns about a point, whose children are still placed from the middle of the bike.
function createHinge(name, { y, z }) {
  const hinge = new THREE.Group();
  hinge.name = name;
  hinge.position.set(0, y, z);
  const content = new THREE.Group();
  content.position.set(0, -y, -z);
  hinge.add(content);
  return { hinge, content };
}

// Everything that turns with the handlebar, about a line that leans back as the fork does.
function createSteeringHinge() {
  const { hinge, content } = createHinge('steering', STEERING);
  const turning = new THREE.Group();
  const upright = new THREE.Group();
  hinge.rotation.x = STEERING.rake;
  upright.rotation.x = -STEERING.rake;
  hinge.add(turning.add(upright.add(content)));
  return { hinge, turning, content };
}

// Wheel on its axle, which can roll about x.
function createRollingWheel(name, mesh, axle) {
  const wheel = new THREE.Group().add(mesh);
  wheel.name = name;
  wheel.position.set(0, axle.y, axle.z);
  return wheel;
}

// How high the road is at x, z below a bike in this driving `state`, if nobody says so: that of the
// drawn state, or a plane under the wheels.
function findRoad({ x = 0, y = 0, z = 0, yaw = 0, crossfall = 0, surfaceHeightAt }) {
  if (surfaceHeightAt) return surfaceHeightAt;
  return (atX, atZ) =>
    y + ((atX - x) * Math.cos(yaw) - (atZ - z) * Math.sin(yaw)) * Math.tan(crossfall);
}

// The bike taxi with its rider. `riderDetail` is how finely he is made, as in personModel.js. Only a
// bike with a `close` rider can be looked at from his seat and takes a passenger.
// `getGroundHeight` is how high the road is at x, z, with its potholes and speed breakers, for the feet of the rider.
export function createBikeModel({ riderDetail = 'close', getGroundHeight = null } = {}) {
  const isClose = riderDetail === 'close';
  const paint = createPainter();
  const labels = createLabels('');
  const rider = createRider(riderDetail);
  const passenger = isClose ? createPassengerSeat('near') : null;
  const hornPress = createHornPress();
  const shiftRider = createRiderShift(BIKE.lean);
  const feet = createFeet();
  const headlamp = createHeadlamp(isClose);
  const tailGlow = createTailGlow([TAIL_LAMP]);
  const backfire = createBackfire();

  const frontWheel = createRollingWheel(
    'frontWheel',
    paint(...createFrontWheel()),
    FRONT_AXLE
  );
  const rearWheel = createRollingWheel(
    'rearWheel',
    paint(...createRearWheel()),
    REAR_AXLE
  );
  const frontSuspension = new THREE.Group().add(paint(createLowerFork()), frontWheel);
  frontSuspension.name = 'frontSuspension';
  const swingarm = createHinge('swingarm', SWINGARM_PIVOT);
  swingarm.content.add(paint(createSwingarm()), rearWheel);

  const steering = createSteeringHinge();
  const outsideGrips = paint(...createOutsideGrips());
  steering.content.add(
    paint(...createSteering()),
    labels.steering,
    headlamp.group,
    outsideGrips,
    frontSuspension
  );
  const cockpit = isClose ? createCockpit(paint) : null;
  if (cockpit) steering.content.add(cockpit.group);

  const bodywork = paint(
    createTank(),
    createFillerCap(TANK),
    createSeatAndTail(),
    createGrabRail(),
    ...createEngine(),
    createExhaust(),
    createCrashGuard(),
    createFrame(),
    createShocks(),
    createRearEnd()
  );

  // Leans about the line on the road between the wheels.
  const chassis = new THREE.Group().add(
    bodywork,
    labels.body,
    swingarm.hinge,
    steering.hinge,
    rider.root,
    tailGlow.points,
    backfire.group
  );
  if (passenger) chassis.add(passenger.root);
  chassis.name = 'chassis';
  const suspension = new THREE.Group().add(chassis);
  suspension.name = 'suspension';
  const shadow = createContactShadow(1.25, 2.9, { strength: 0.75 });
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  root.add(shadow, suspension);

  let isInside = false;
  const eyesPlace = new THREE.Vector3();

  // `state` is { x, y, z, yaw, crossfall, speed, steer, lean }: `steer` from -1 to 1 turns left, `lean`
  // is in radians to the right, and `gear` and `fuel` are optional. `bump` is how far the bike and
  // both wheels are lifted, in metres and radians, and `heat` that of its silencer.
  function update(state, { bump = NO_BUMP, heat = 0 } = {}, dt = 0) {
    const {
      x = 0,
      y = 0,
      z = 0,
      yaw = 0,
      crossfall = 0,
      speed = 0,
      steer = 0,
      lean = 0
    } = state;
    root.position.set(x, y, z);
    root.rotation.set(0, yaw, crossfall);
    drapeShadow(shadow, state);
    suspension.position.y = bump.lift;
    suspension.rotation.set(bump.pitch, 0, bump.roll);
    chassis.rotation.z = -lean;
    tailGlow.update(speed, dt);
    backfire.update(heat, dt);
    const angle = steer * STEERING.turn;
    steering.turning.rotation.y = angle;
    rider.setSteer(angle);
    rider.setLean(lean);
    rider.setShift(shiftRider({ lean, speed }, dt));
    // Whoever climbs back on puts his feet on the pegs first.
    if (!rider.root.visible) feet.reset();
    const shownFeet = feet.update({ x, z, yaw, speed, lean }, dt);
    rider.setFeet(
      isOnPegs(shownFeet) ? null : shownFeet,
      getGroundHeight ?? findRoad(state)
    );
    frontSuspension.position.copy(FORK).multiplyScalar(bump.wheels.front);
    swingarm.hinge.rotation.x = -bump.wheels.rear / (REAR_AXLE.z - SWINGARM_PIVOT.z);
    for (const wheel of [frontWheel, rearWheel]) {
      wheel.rotation.x -= (speed / WHEEL_RADIUS) * dt;
    }
    const { reach, press } = hornPress.update(dt);
    if (!isInside) return;
    rider.setThumb(reach);
    cockpit.horn.setPress(press);
    cockpit.display.show({ speed, gear: state.gear, fuel: state.fuel });
  }

  // Prepares the bike for a camera at the eyes of the rider: without his head and the passenger behind
  // him, and with the switches and the display.
  function showFromInside(isNowInside) {
    if (!cockpit) return;
    isInside = isNowInside;
    rider.setInside(isInside);
    rider.setThumb(0);
    // The hand on his shoulder would be right before his eyes.
    passenger.root.visible = !isInside;
    cockpit.group.visible = isInside;
    outsideGrips.visible = !isInside;
  }

  // Where the rider looks from, in the world.
  function getEyes() {
    return rider.eyes.getWorldPosition(eyesPlace);
  }

  // Where smoke comes out of the silencer, in the world.
  function getPipeEnd() {
    const { x, y, z } = SILENCER_END;
    return chassis.localToWorld(new THREE.Vector3(x, y, z));
  }

  // Lights its lamps, from 0 by day to 1 at night.
  function setNightfall(amount) {
    headlamp.setNightfall(amount);
    tailGlow.setNightfall(amount);
  }

  return {
    root,
    chassis,
    wheels: [frontWheel, rearWheel],
    rider,
    passenger,
    update,
    getEyes,
    getPipeEnd,
    pressHorn: hornPress.start,
    // Lets the flame of a bang shoot out of the silencer.
    bang: backfire.bang,
    showFromInside,
    viewPitch: RIDER_VIEW_PITCH,
    // Takes the passenger { kind, id } on board, or null for nobody.
    setPassenger: passenger?.show,
    // Paints a number of shared/numberPlates.js on its plates.
    setPlate: labels.setPlate,
    setNightfall
  };
}

// What only the rider sees, hidden until he looks out.
function createCockpit(paint) {
  const group = new THREE.Group();
  group.name = 'cockpit';
  const display = createDisplay();
  const horn = createHornButton(paint);
  group.add(paint(...createCloseHandlebar()), display.mesh, horn.group);
  group.visible = false;
  return { group, display, horn };
}
