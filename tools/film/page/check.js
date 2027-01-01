import * as THREE from 'three';

// Looks for mistakes in a shot, picture by picture, before it is filmed.

// How near anything may come to the camera, in metres.
const ROOM = 0.12;
// How far two vehicles may push into each other: a scrape is allowed.
const SCRAPE = 0.15;
// How far a hand may be from what it holds, and how much of its length an arm has at least when it is bent.
const REACH = 0.02;
const BENT = 0.36;
const WAYS = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) =>
    [-1, 0, 1]
      .filter((z) => x || y || z)
      .map((z) => new THREE.Vector3(x, y, z).normalize())
  )
);

// How deep two standing boxes { x, z, yaw, halfWidth, halfLength } are in each other, or 0.
export function getOverlap(one, other) {
  const axes = [one, other].flatMap(({ yaw }) => [
    [Math.cos(yaw), -Math.sin(yaw)],
    [Math.sin(yaw), Math.cos(yaw)]
  ]);
  const getHalf = ({ yaw, halfWidth, halfLength }, [x, z]) =>
    Math.abs(Math.cos(yaw) * x - Math.sin(yaw) * z) * halfWidth +
    Math.abs(Math.sin(yaw) * x + Math.cos(yaw) * z) * halfLength;
  const depths = axes.map((axis) => {
    const away = Math.abs((other.x - one.x) * axis[0] + (other.z - one.z) * axis[1]);
    return getHalf(one, axis) + getHalf(other, axis) - away;
  });
  return Math.max(0, Math.min(...depths));
}

// Returns a function that says what the camera of a stage touches, or null.
export function createCameraCheck({ scene, camera }) {
  const ray = new THREE.Raycaster();
  ray.far = ROOM;
  const isSolid = (object) =>
    object.isMesh &&
    !object.isSkinnedMesh &&
    !object.isInstancedMesh &&
    object.geometry.attributes.position?.array;
  return () => {
    const near = [];
    scene.traverseVisible((object) => {
      if (!isSolid(object)) return;
      const { geometry, matrixWorld } = object;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const ball = geometry.boundingSphere.clone().applyMatrix4(matrixWorld);
      if (ball.distanceToPoint(camera.position) < ROOM) near.push(object);
    });
    for (const way of WAYS) {
      ray.set(camera.position, way);
      const [hit] = ray.intersectObjects(near, false);
      if (hit) return hit.object.name || hit.object.geometry.type;
    }
    return null;
  };
}

// How many arms of `figures` of figure.js do not reach what they should, or are folded up more than an elbow can.
export const countShortArms = (figures) =>
  figures.flatMap(({ getArms }) =>
    Object.values(getArms()).filter(
      ({ start, end, wanted, lengths }) =>
        end.distanceTo(wanted) > REACH ||
        start.distanceTo(end) < BENT * (lengths[0] + lengths[1])
    )
  ).length;

// How many of these vehicles are inside of each other.
export const countCrashes = (states) =>
  states.flatMap((one, i) =>
    states.slice(i + 1).filter((other) => getOverlap(one, other) > SCRAPE)
  ).length;

// Where `values`, one for each picture, turn back after more than `most`, as { at, size }: a camera that shakes.
export function findTurns(values, most) {
  const turns = [];
  let from = values[0];
  let way = 0;
  for (let i = 1; i < values.length; i++) {
    const now = Math.sign(values[i] - values[i - 1]);
    if (now === 0 || now === way) continue;
    const size = Math.abs(values[i - 1] - from);
    if (way !== 0) {
      if (size > most) turns.push({ at: i - 1, size });
      from = values[i - 1];
    }
    way = now;
  }
  return turns;
}
