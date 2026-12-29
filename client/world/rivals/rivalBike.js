import * as THREE from 'three';
import { createBikeFall, getDrawnLean } from '../../../shared/bikeFall.js';
import { BIKE, RIVALS } from '../../../shared/config.js';
import { getDirections } from '../../../shared/traffic/impact.js';
import { getDrawnSteer } from '../../bike/drawnSteer.js';
import { createHeadlamp } from '../../bike/headlamp.js';
import { TAIL_LAMP } from '../../bike/measures.js';
import { createBikeModel } from '../../bike/model.js';
import { createThrownRiders } from '../../bike/thrownRiders.js';
import { enableShadows } from '../sun.js';
import { createTailGlow } from '../tailGlow.js';
import { BIKE_TAXIS } from '../traffic/twoWheelerLooks.js';
import { createRiddenTwoWheeler } from '../traffic/twoWheelerModel.js';

// The bike taxi of the traffic that has only its driver looks the same from far away.
const FAR_LOOK = BIKE_TAXIS.find(({ riders }) => riders.length === 1);
// Others see nobody behind a rival, on a bike as little as in an auto.
const EMPTY_SEAT = { takeOff: () => null };

// A simple bike for far away, with the same lamps.
function createFarModel() {
  const headlamp = createHeadlamp(false);
  const tailGlow = createTailGlow([TAIL_LAMP]);
  const root = new THREE.Group().add(
    createRiddenTwoWheeler(FAR_LOOK, 'middle'),
    headlamp.group,
    tailGlow.points
  );
  root.rotation.order = 'YXZ';
  return {
    root,
    update({ x, y, z, yaw, speed }, lean, dt) {
      root.position.set(x, y, z);
      root.rotation.set(0, yaw, -lean);
      tailGlow.update(speed, dt);
    },
    setNightfall(amount) {
      headlamp.setNightfall(amount);
      tailGlow.setNightfall(amount);
    }
  };
}

// The bike of another player with its rider. `number` is on its plate, and `getGroundHeight` and
// `getFreeWay` are those of thrownRiders.js.
export function createRivalBike(number, surroundings) {
  const model = createBikeModel({
    riderDetail: 'near',
    getGroundHeight: surroundings.getGroundHeight,
    numberLines: ['MH 12', `BT ${String(number).padStart(4, '0')}`]
  });
  const far = createFarModel();
  const fall = createBikeFall();
  const thrown = createThrownRiders({
    ...surroundings,
    rider: model.rider,
    seat: EMPTY_SEAT,
    onPassengerUp() {}
  });
  const group = new THREE.Group().add(model.root, far.root, thrown.group);
  enableShadows(group);
  group.visible = false;

  // Goes over to a `side`, 1 for right and -1 for left. `state` is its driving state just before.
  function fallOver(state, side) {
    const { forward } = getDirections(state.yaw);
    const speed = state.speed * BIKE.fall.thrown.speedShare;
    thrown.throwOff(state, { x: forward.x * speed, z: forward.z * speed }, side);
    fall.goOver(side);
  }

  // Call once per frame with how it drives, as from rideHeight.js, and how far away the camera is.
  function update(state, distance, dt) {
    group.visible = true;
    fall.update(state.speed, dt);
    const pose = fall.read(1);
    const isDown = fall.isDown();
    const isNear = isDown || distance < RIVALS.bikeDetail;
    const lean = getDrawnLean(state.tilt, pose);
    model.root.visible = isNear;
    far.root.visible = !isNear;
    model.rider.root.visible = !isDown;
    if (isNear) {
      model.update({ ...state, steer: getDrawnSteer(state, pose), lean }, {}, dt);
    } else far.update(state, lean, dt);
    thrown.update(state, pose, dt);
  }

  // Stands upright again and out of sight, for the next player.
  function reset() {
    group.visible = false;
    fall.reset();
    thrown.reset();
  }

  return {
    group,
    update,
    fallOver,
    reset,
    // Lets the flame shoot out of the silencer.
    bang: model.bang,
    getPipeEnd: model.getPipeEnd,
    setNightfall(amount) {
      model.setNightfall(amount);
      far.setNightfall(amount);
    }
  };
}
