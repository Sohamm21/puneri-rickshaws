import { clamp, easeBetween, lerp } from '../../shared/math.js';
import { RICKSHAW } from '../../shared/config.js';
import { HEADLIGHT } from './front.js';

// How the outline of each auto differs from the classic one: the same shapes, bent. All sizes are in metres. x is
// right, y is up and -z is the front. The flat back of the hood, the seats and the driver stay where they are.

const ROOF_EDGE = 1.5;
const ROOF_HALF_WIDTH = 0.62;
// Metres beside a point at which a bend is looked at, to find out how it turns a surface.
const NEARBY = 0.0005;

// 1 in the middle of the roof and 0 at its sides and ends, for a point above its edges.
function getRoofShare(x, y, z) {
  if (y <= ROOF_EDGE) return 0;
  const across = clamp(1 - (x / ROOF_HALF_WIDTH) ** 2, 0, 1);
  return across * easeBetween(-0.98, -0.6, z) * easeBetween(1.24, 0.75, z);
}

// Bends that only move the roof up or down, by `lift(x, z)` metres in its middle.
const liftRoof = (lift) => (name, x, y, z) => [
  x,
  y + getRoofShare(x, y, z) * lift(x, z),
  z
];

// Whether a point belongs to a headlight or to the ring around it.
const isLamp = (name, x, y, z) =>
  (name === 'headlight' || name === 'chrome') &&
  z < -1.1 &&
  Math.hypot(Math.abs(x) - HEADLIGHT.x, y - HEADLIGHT.y) < 0.1;
const isLampPanel = (name, x, y, z) =>
  name === 'trim' &&
  z < -0.9 &&
  Math.abs(x) > 0.16 &&
  Math.abs(x) < 0.52 &&
  Math.abs(y - HEADLIGHT.y) < 0.105;

// Makes the headlights wider or higher around their middle.
function stretchLamp([x, y, z], across, up) {
  const middle = Math.sign(x) * HEADLIGHT.x;
  return [middle + (x - middle) * across, HEADLIGHT.y + (y - HEADLIGHT.y) * up, z];
}

// Flat roof and slim lamps.
function bendElectric(name, x, y, z) {
  if (isLamp(name, x, y, z)) return stretchLamp([x, y, z], 1.4, 0.42);
  if (isLampPanel(name, x, y, z)) return stretchLamp([x, y, z], 1, 0.6);
  return liftRoof(() => -0.03)(name, x, y, z);
}

// A square lamp on the right that never belonged there, a bumper that has hit something, and a roof that hangs through
// between its bars, more so on one side.
function bendOld(name, x, y, z) {
  if (x > 0 && isLamp(name, x, y, z)) {
    const [across, up] = [x - HEADLIGHT.x, y - HEADLIGHT.y];
    const larger =
      Math.hypot(across, up) / Math.max(Math.abs(across), Math.abs(up), 1e-6);
    return stretchLamp([x, y, z], lerp(1, larger, 0.8), lerp(1, larger, 0.8) * 0.9);
  }
  if (name === 'yellow' && y < 0.5 && z > 1) {
    const dent = Math.exp(-(((x - 0.4) / 0.13) ** 2));
    return [x, y - dent * 0.018 - (x + 0.6) * 0.012, z - dent * 0.03];
  }
  const between = Math.sin(((z + 0.8) / 0.62) * Math.PI) ** 2;
  return liftRoof((across) => 0.012 - between * 0.06 + across * 0.05)(name, x, y, z);
}

// Higher and round, with wider arches over the rear wheels.
function bendRoyal(name, x, y, z) {
  const distance = Math.hypot(y - RICKSHAW.wheelRadius, z - RICKSHAW.wheelbase / 2);
  if (
    name === 'paint' &&
    Math.abs(x) > 0.58 &&
    distance > 0.284 &&
    distance < 0.322 &&
    y > 0.25
  )
    return [x + Math.sign(x) * 0.014, y + 0.008, z];
  if (isLamp(name, x, y, z)) return stretchLamp([x, y, z], 1.06, 1.06);
  return liftRoof(() => 0.095)(name, x, y, z);
}

const BODIES = {
  electric: bendElectric,
  wedding: liftRoof(() => 0.06),
  night: liftRoof((x, z) => -0.075 * clamp((z + 0.9) / 0.7, 0, 1)),
  royal: bendRoyal,
  old: bendOld
};

// Smooth covers over the slots of the rims.
function closeWheel(name, x, y, z) {
  const radius = Math.hypot(y, z);
  if (name !== 'chrome' || radius > 0.137) return [x, y, z];
  return [Math.sign(x) * lerp(0.058, 0.05, radius / 0.137), y, z];
}

// A deeper and wider mudguard over the front wheel.
function widenMudguard(name, x, y, z) {
  const distance = Math.hypot(y, z);
  if (name !== 'paint' || distance < RICKSHAW.wheelRadius + 0.014) return [x, y, z];
  return [x * 1.28, y * 1.03, z * 1.05];
}

const BENDS = {
  body: BODIES,
  wheel: { electric: closeWheel },
  fork: { royal: widenMudguard }
};

// How the `part` of an auto is bent: 'body', 'wheel' or 'fork'. Returns null if it is as on the classic one, otherwise
// `bend(name, x, y, z)`, which gives the new place of a point. `name` is the one of its material.
export const getBend = (part, look) => BENDS[part]?.[look] ?? null;

const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// Bends some points of a shape, and turns their normals along. `from` has the arrays { position, normal } of the
// classic shape, `to` gets the new ones, and both can be the same.
export function bendPoints(
  bend,
  name,
  from,
  to,
  start = 0,
  count = from.position.length / 3
) {
  for (let i = start * 3; i < (start + count) * 3; i += 3) {
    const [x, y, z] = [from.position[i], from.position[i + 1], from.position[i + 2]];
    const normal = [from.normal[i], from.normal[i + 1], from.normal[i + 2]];
    const place = bend(name, x, y, z);
    if (place[0] !== x || place[1] !== y || place[2] !== z) {
      const [alongX, alongY, alongZ] = [
        bend(name, x + NEARBY, y, z),
        bend(name, x, y + NEARBY, z),
        bend(name, x, y, z + NEARBY)
      ].map((beside) => subtract(beside, place));
      const turns = [cross(alongY, alongZ), cross(alongZ, alongX), cross(alongX, alongY)];
      const turned = [0, 1, 2].map((axis) =>
        turns.reduce((sum, turn, side) => sum + turn[axis] * normal[side], 0)
      );
      const length = Math.hypot(...turned);
      if (length > 0) turned.forEach((value, axis) => (normal[axis] = value / length));
    }
    to.position.set(place, i);
    to.normal.set(normal, i);
  }
}
