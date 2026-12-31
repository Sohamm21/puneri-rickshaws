import RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { PARKED_SCOOTER, STREET } from '../../shared/config.js';
import { createNearbySquares } from './nearbySquares.js';
import {
  blendPoses,
  createScooterShape,
  getKnock,
  getKnockStrength,
  getScooterFootprint,
  readMotion,
  readPose
} from './scooterBody.js';

// Metres and radians below which a scooter was only shaken, not moved.
const LEAST_SLIDE = 0.02;
const LEAST_TURN = 0.02;
const AT_REST = { move: new Vector3(), turn: new Vector3() };

// Asleep, a scooter stands perfectly still until something touches it.
function createBody(world, { x, z, yaw }) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, 0, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      .setAngularDamping(PARKED_SCOOTER.angularDamping)
      .setSleeping(true)
  );
  world.createCollider(createScooterShape(), body);
  return body;
}

// Takes a scooter out of the physics engine, or puts it back in as still as it was.
function switchBody(body, isOn) {
  if (body.isEnabled() === isOn) return;
  body.setEnabled(isOn);
  // Otherwise the engine wakes it up to look whether it should fall.
  body.sleep();
}

// Whether a scooter is noticeably away from where it was parked.
function hasLeft(home, { position, rotation }) {
  return (
    position.distanceTo(home.position) > LEAST_SLIDE ||
    rotation.angleTo(home.rotation) > LEAST_TURN
  );
}

// The parked scooters as things that can be hit: they tip over, slide and knock down the next
// ones. `road` tells which of them ended up where traffic drives, and `surfaceHeightAt` how high
// the footpath is, because the ground is flat for physics. `onKnock` is called with a strength
// from 0 to 1 for the hardest knock of each step that can be heard. `keepNear` of nearbySquares.js switches those
// off that nothing can touch.
export function createParkedScooters(
  world,
  road,
  surfaceHeightAt,
  parkedScooters,
  onKnock = () => {}
) {
  const scooters = parkedScooters.map((place, index) => {
    const body = createBody(world, place);
    const pose = readPose(body);
    return {
      index,
      body,
      home: pose,
      previous: pose,
      pose,
      stillFor: 0,
      motion: AT_REST,
      // Whether something could touch it where it was parked.
      isNear: true
    };
  });
  const byHandle = new Map(scooters.map((scooter) => [scooter.body.handle, scooter]));
  // Those that are not where their owner left them.
  const moved = new Set();
  // Those that went back since the last time they were drawn.
  const returned = new Set();

  const squares = createNearbySquares();
  for (const scooter of scooters) {
    squares.add(scooter.home.position, (isNear) => {
      scooter.isNear = isNear;
      // One that was moved may lie in another square, so it stays on until it is back.
      if (!moved.has(scooter)) switchBody(scooter.body, isNear);
    });
  }

  // Stands a scooter up again where it was parked.
  function putBack(scooter) {
    const { body, home } = scooter;
    body.setTranslation(home.position, false);
    body.setRotation(home.rotation, false);
    body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    body.sleep();
    Object.assign(scooter, { previous: home, pose: home, stillFor: 0, motion: AT_REST });
    switchBody(body, scooter.isNear);
    moved.delete(scooter);
    returned.add(scooter);
  }

  // The owner comes back for a scooter once nobody is there to see it.
  function tidyUp(scooter, rickshaw, dt) {
    scooter.stillFor += dt;
    if (scooter.stillFor < PARKED_SCOOTER.returnDelay) return;
    const isFar = [scooter.pose, scooter.home].every(
      ({ position: { x, z } }) =>
        Math.hypot(x - rickshaw.x, z - rickshaw.z) > PARKED_SCOOTER.returnDistance
    );
    if (isFar) putBack(scooter);
  }

  // Call once per physics step, after world.step().
  function update(rickshaw, dt) {
    for (const scooter of moved) scooter.previous = scooter.pose;
    let hardest = 0;
    world.forEachActiveRigidBody((body) => {
      const scooter = byHandle.get(body.handle);
      if (!scooter) return;
      const pose = readPose(body);
      if (!moved.has(scooter) && !hasLeft(scooter.home, pose)) return;
      moved.add(scooter);
      scooter.pose = pose;
      scooter.stillFor = 0;
      const motion = readMotion(body);
      hardest = Math.max(hardest, getKnock(scooter.motion, motion));
      scooter.motion = motion;
    });
    const strength = getKnockStrength(hardest);
    if (strength !== null) onKnock(strength);
    for (const scooter of moved) {
      if (scooter.body.isSleeping()) tidyUp(scooter, rickshaw, dt);
    }
  }

  // Everything that has to be drawn somewhere else, `progress` of the way between two steps, as
  // { index, position, rotation }.
  function getMoved(progress) {
    const drawn = [...returned, ...moved].map(({ index, previous, pose }) => ({
      index,
      ...blendPoses(previous, pose, progress, surfaceHeightAt)
    }));
    returned.clear();
    return drawn;
  }

  // Where the scooters are that may still slide or fall, as { x, z }.
  function getLoose() {
    return [...moved].map(({ pose }) => pose.position);
  }

  // The ground covered by scooters that traffic has to steer round.
  function getObstacles() {
    return [...moved]
      .map(({ pose }) => getScooterFootprint(pose))
      .filter(
        ({ x, z }) => Math.abs(road.nearest(x, z).offset) < STREET.drivingHalfWidth
      );
  }

  // Puts every scooter back, for a new game.
  function reset() {
    for (const scooter of moved) putBack(scooter);
  }

  return { keepNear: squares.keepNear, update, getMoved, getLoose, getObstacles, reset };
}
