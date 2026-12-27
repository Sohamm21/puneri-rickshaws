import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import { PARKED_SCOOTER, STREET } from '../../shared/config.js';
import { SCOOTER_FOOTPRINT } from '../../shared/map/scooterParking.js';
import { clamp, lerp } from '../../shared/math.js';

const { halfWidth: HALF_WIDTH, halfLength: HALF_LENGTH } = SCOOTER_FOOTPRINT;
// Outline from the stand up to the mirrors: [height, half width, half length]. The narrow foot is
// what makes a scooter easy to tip over.
const OUTLINE = [
  [0, 0.06, 0.62],
  [0.45, 0.24, HALF_LENGTH],
  [0.95, HALF_WIDTH, 0.6],
  [1.08, 0.2, 0.4]
];
const LYING_HALF_WIDTH = OUTLINE.at(-1)[0] / 2;
const UP = new Vector3(0, 1, 0);
// Metres and radians below which a scooter was only shaken, not moved.
const LEAST_SLIDE = 0.02;
const LEAST_TURN = 0.02;
const AT_REST = { move: new Vector3(), turn: new Vector3() };

function createShape() {
  const corners = OUTLINE.flatMap(([y, x, z]) =>
    [-1, 1].flatMap((side) => [...[side * x, y, -z], ...[side * x, y, z]])
  );
  return RAPIER.ColliderDesc.convexHull(new Float32Array(corners))
    .setMass(PARKED_SCOOTER.mass)
    .setFriction(PARKED_SCOOTER.friction);
}

// Asleep, a scooter costs next to nothing and stands perfectly still until something touches it.
function createBody(world, { x, z, yaw }) {
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, 0, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      .setAngularDamping(PARKED_SCOOTER.angularDamping)
      .setSleeping(true)
  );
  world.createCollider(createShape(), body);
  return body;
}

// Where a body is now: its foot, and how it is turned.
function readPose(body) {
  const { x, y, z } = body.translation();
  const { x: turnX, y: turnY, z: turnZ, w } = body.rotation();
  return {
    position: new Vector3(x, y, z),
    rotation: new Quaternion(turnX, turnY, turnZ, w)
  };
}

// Whether a scooter is noticeably away from where it was parked.
function hasLeft(home, { position, rotation }) {
  return (
    position.distanceTo(home.position) > LEAST_SLIDE ||
    rotation.angleTo(home.rotation) > LEAST_TURN
  );
}

// How suddenly a scooter's movement changed since the last step, in metres a second.
function getKnock(scooter) {
  const { x, y, z } = scooter.body.linvel();
  const turn = scooter.body.angvel();
  const now = { move: new Vector3(x, y, z), turn: new Vector3(turn.x, turn.y, turn.z) };
  const { move: moveBefore, turn: turnBefore } = scooter.motion;
  scooter.motion = now;
  // Turning moves the handlebars about as fast as the radians a second.
  return now.move.distanceTo(moveBefore) + now.turn.distanceTo(turnBefore) * 0.5;
}

// The ground a scooter covers, wider the further it has gone over.
function getFootprint({ position, rotation }) {
  const up = UP.clone().applyQuaternion(rotation);
  const nose = new Vector3(0, 0, -1).applyQuaternion(rotation);
  const middle = position.clone().addScaledVector(up, LYING_HALF_WIDTH);
  return {
    x: middle.x,
    z: middle.z,
    yaw: Math.atan2(-nose.x, -nose.z),
    halfWidth: lerp(LYING_HALF_WIDTH, HALF_WIDTH, Math.abs(up.y)),
    halfLength: HALF_LENGTH
  };
}

// The parked scooters as things that can be hit: they tip over, slide and knock down the next
// ones. `road` tells which of them ended up where traffic drives, and `surfaceHeightAt` how high
// the footpath is, because the ground is flat for physics. `onKnock` is called with a strength
// from 0 to 1 for the hardest knock of each step that can be heard.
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
      motion: AT_REST
    };
  });
  const byHandle = new Map(scooters.map((scooter) => [scooter.body.handle, scooter]));
  // Those that are not where their owner left them.
  const moved = new Set();
  // Those that went back since the last time they were drawn.
  const returned = new Set();

  // Stands a scooter up again where it was parked.
  function putBack(scooter) {
    const { body, home } = scooter;
    body.setTranslation(home.position, false);
    body.setRotation(home.rotation, false);
    body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    body.sleep();
    Object.assign(scooter, { previous: home, pose: home, stillFor: 0, motion: AT_REST });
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
      hardest = Math.max(hardest, getKnock(scooter));
    });
    const { least, loudest } = PARKED_SCOOTER.knock;
    if (hardest > least) onKnock(clamp((hardest - least) / (loudest - least), 0, 1));
    for (const scooter of moved) {
      if (scooter.body.isSleeping()) tidyUp(scooter, rickshaw, dt);
    }
  }

  // Everything that has to be drawn somewhere else, `progress` of the way between two steps, as
  // { index, position, rotation }.
  function getMoved(progress) {
    const drawn = [...returned, ...moved].map(({ index, previous, pose }) => {
      const position = previous.position.clone().lerp(pose.position, progress);
      position.y += surfaceHeightAt(position.x, position.z);
      const rotation = previous.rotation.clone().slerp(pose.rotation, progress);
      return { index, position, rotation };
    });
    returned.clear();
    return drawn;
  }

  // The ground covered by scooters that traffic has to steer round.
  function getObstacles() {
    return [...moved]
      .map(({ pose }) => getFootprint(pose))
      .filter(
        ({ x, z }) => Math.abs(road.nearest(x, z).offset) < STREET.drivingHalfWidth
      );
  }

  // Puts every scooter back, for a new game.
  function reset() {
    for (const scooter of moved) putBack(scooter);
  }

  return { update, getMoved, getObstacles, reset };
}
