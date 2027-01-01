import * as THREE from 'three';
import { clamp, easeBetween } from '../../../shared/math.js';
import { createRandom } from '../../../shared/random.js';

// A film camera held upright: the picture is 36 mm high.
const FRAME_HEIGHT = 36;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
// How a hand or a mount shakes: how often a second, and how much of the whole.
const RHYTHMS = [
  [0.7, 1],
  [1.9, 0.6],
  [4.3, 0.34],
  [9.7, 0.2],
  [17, 0.12]
];
const AXES = ['yaw', 'pitch', 'roll'];

// The vertical angle of view of a lens, in degrees.
export const getVerticalAngle = (millimetres) =>
  THREE.MathUtils.radToDeg(2 * Math.atan(FRAME_HEIGHT / 2 / millimetres));

// How the camera shakes at a `time`, as { yaw, pitch, roll } in radians for an amount of 1.
export function getShake(time, seed = 1) {
  const random = createRandom(seed);
  return Object.fromEntries(
    AXES.map((axis) => [
      axis,
      0.01 *
        RHYTHMS.reduce(
          (sum, [rate, share]) =>
            sum + share * Math.sin((time * rate + random()) * Math.PI * 2),
          0
        )
    ])
  );
}

// How far a knock at `start` still throws the camera about, from 1 to 0.
export function getKnock(time, start, length = 0.5) {
  const since = time - start;
  return since < 0 ? 0 : clamp(1 - since / length, 0, 1) ** 2;
}

// How a drone or a crane still sways: how often a second, and how much of the whole. Nothing here is fast, because a small
// tremble all the time looks like a mistake.
const SWAY = [
  [0.21, 1],
  [0.47, 0.5],
  [0.83, 0.25]
];
// The lens for which a sway or a push of 1 is meant. A longer one would show more of it.
const CALM_LENS = 24;
// How far a push of 1 turns the camera down, in radians, and which part of its time it takes to get there.
const PUSH = 0.012;
const PUSH_RISES = 0.16;

// How the camera sways at a `time`, as { yaw, pitch, roll } in radians for an amount of 1.
export function getSway(time, seed = 1) {
  const random = createRandom(seed);
  return Object.fromEntries(
    AXES.map((axis) => [
      axis,
      0.002 *
        SWAY.reduce(
          (sum, [rate, share]) =>
            sum + share * Math.sin((time * rate + random()) * Math.PI * 2),
          0
        )
    ])
  );
}

// How hard a hit at `start` pushes the camera: once from 0 to 1 and softly back within `length` seconds.
export function getPush(time, start, length = 0.3) {
  const share = clamp((time - start) / length, 0, 1);
  return share < PUSH_RISES
    ? easeBetween(0, PUSH_RISES, share)
    : 1 - easeBetween(PUSH_RISES, 1, share);
}

// Puts the camera where a `view` says: `from` and `at` as { x, y, z }, `lens` in millimetres, `focus` in metres (that to
// `at` without it), `aperture` as the f-number, and `roll` in radians. It stands on a tripod unless it has a slow `sway`, the
// `push` of a hit from getPush, or the `shake` of a hand, which only the drift, the drop and the knock-down have. `look` is the
// number of this look at the picture and `of` how many there are, each through another part of the lens, and `turn` is
// another angle for each picture. `size` is that of the picture in pixels.
export function placeCamera(camera, view, { time, look, of, turn, size }) {
  const {
    from,
    at,
    lens,
    aperture = 8,
    roll = 0,
    sway = 0,
    push = 0,
    shake = 0,
    seed = 1
  } = view;
  camera.fov = getVerticalAngle(lens);
  camera.near = view.near ?? 0.05;
  camera.position.set(from.x, from.y, from.z);
  camera.up.set(0, 1, 0);
  camera.lookAt(at.x, at.y, at.z);
  const calm = CALM_LENS / lens;
  const swaying = getSway(time, seed);
  camera.rotateY(swaying.yaw * sway * calm);
  camera.rotateX((swaying.pitch * sway - PUSH * push) * calm);
  camera.rotateZ(swaying.roll * sway * calm);
  const wobble = getShake(time, seed);
  camera.rotateY(wobble.yaw * shake);
  camera.rotateX(wobble.pitch * shake);
  camera.rotateZ(wobble.roll * shake + roll);
  camera.updateProjectionMatrix();

  const focus = view.focus ?? camera.position.distanceTo(at);
  const radius = (lens / 1000 / (2 * aperture)) * Math.sqrt((look + 0.5) / of);
  const angle = look * GOLDEN_ANGLE + turn;
  const [x, y] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
  camera.translateX(x);
  camera.translateY(y);
  camera.updateMatrixWorld();
  // What is in focus stays where it is, and the rest moves. The last part softens hard edges by less than a pixel.
  const { elements } = camera.projectionMatrix;
  const within = (share) => (((look + 1) * share) % 1) - 0.5;
  elements[8] -= (elements[0] * x) / focus + (within(0.618) * 2) / size.width;
  elements[9] -= (elements[5] * y) / focus + (within(0.755) * 2) / size.height;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
