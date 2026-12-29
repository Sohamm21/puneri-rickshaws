import { BIKE, CAMERA, DRIVER_CAMERA, RICKSHAW } from '../shared/config.js';
import { createBikeFall, getDrawnLean } from '../shared/bikeFall.js';
import { STEERING } from './bike/measures.js';
import { createThrownRiders } from './bike/thrownRiders.js';
import { createBikeModel } from './bike/model.js';
import { getSteerAngle } from './rickshaw/driving.js';
import { createEngine } from './rickshaw/engine.js';
import { createHandlebarShake } from './rickshaw/handlebarShake.js';
import { createIgnition } from './rickshaw/ignition.js';
import { createSilencer } from './bike/silencer.js';
import { createRickshawModel } from './rickshaw/model.js';
import { createRideHeight } from './rickshaw/rideHeight.js';
import { createSuspension } from './rickshaw/suspension.js';
import { enableShadows } from './world/sun.js';

// A rickshaw stays on its wheels, whatever hits it.
const NEVER_FALLS = {
  hit: () => 'none',
  update() {},
  getControls: (input) => input,
  isDown: () => false,
  isProtected: () => false,
  read: () => null,
  reset() {}
};

// Nobody comes off a rickshaw either.
const NOBODY_THROWN = { group: null, update() {}, reset() {}, getFootprints: () => [] };

// What a rickshaw adds to createRide.
function createAuto() {
  const model = createRickshawModel();
  return {
    numbers: RICKSHAW,
    model,
    fall: NEVER_FALLS,
    thrown: NOBODY_THROWN,
    canSpit: true,
    silencer: null,
    // Passengers call out to it.
    isCalled: true,
    // Its old engine smokes, and that of a bike does not.
    hasSmoke: true,
    chaseView: CAMERA,
    driverView: DRIVER_CAMERA,
    draw: (state, { bump, bar, spitLean }, dt) =>
      model.update(state, { bump, bar, lean: spitLean }, dt)
  };
}

// What a bike taxi adds to createRide.
function createBike(surroundings) {
  const model = createBikeModel();
  const fall = createBikeFall();
  const silencer = createSilencer();
  const { rider } = model;
  return {
    numbers: BIKE,
    model,
    fall,
    thrown: createThrownRiders({ ...surroundings, rider, seat: model.passenger }),
    canSpit: false,
    silencer,
    isCalled: false,
    hasSmoke: false,
    chaseView: { ...CAMERA, ...BIKE.camera },
    driverView: { ...DRIVER_CAMERA, ...BIKE.driverCamera },
    draw(state, { bump, bar, pose }, dt) {
      // The bar turns as far as the front wheel does, and flops over when the bike lies down.
      const turned = (state.steer * getSteerAngle(state.speed, BIKE)) / STEERING.turn;
      const flopped = -pose.lie * BIKE.fall.barFlop;
      const steer = turned + flopped + bar.turn / STEERING.turn;
      rider.root.visible = !fall.isDown();
      silencer.update(dt);
      model.update(
        { ...state, steer, lean: getDrawnLean(state.tilt, pose) },
        { bump, heat: silencer.getHeat() },
        dt
      );
    }
  };
}

const KINDS = {
  auto: { create: createAuto, ignition: undefined, engine: undefined },
  bike: { create: createBike, ignition: BIKE.ignition, engine: BIKE.engine }
};

// Everything that belongs to one vehicle that the player can drive: its numbers, model, springs,
// engine and views. `kind` is one of shared/vehicles.js. The solid body is not part of it, because
// driving.js has only one at a time. `ground` and `onHit` are those of suspension.js, and
// `getGroundHeight`, `getFreeWay` and `onPassengerUp` those of thrownRiders.js.
export function createRide(
  kind,
  { surfaceHeightAt, ground, onHit, onEngineStarted, ...surroundings }
) {
  const { create, ignition, engine } = KINDS[kind];
  const parts = create(surroundings);
  const { numbers, model, fall, thrown, silencer } = parts;
  const suspension = createSuspension({ ...ground, onHit }, numbers);
  const handlebarShake = createHandlebarShake(numbers);
  enableShadows(model.root);

  // Stands upright and still, for a new game or another place.
  function reset() {
    suspension.reset();
    handlebarShake.reset();
    fall.reset();
    thrown.reset();
    silencer?.reset();
  }

  return {
    ...parts,
    suspension,
    handlebarShake,
    applyRideHeight: createRideHeight(surfaceHeightAt, numbers),
    engine: createEngine(numbers, engine),
    ignition: createIgnition(onEngineStarted, ignition),
    reset
  };
}
