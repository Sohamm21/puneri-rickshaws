import { getSidewaysAcceleration, createTilt } from '../../../client/rickshaw/tilt.js';
import { PHYSICS } from '../../../shared/config.js';
import { angleDifference, clamp, easeBetween, lerp } from '../../../shared/math.js';
import { getVehicleNumbers } from '../../../shared/vehicles.js';

const STEP = 1 / 120;
// How far the front wheel turns at full steer, as in client/rickshaw/model.js.
const FULL_STEER = 0.5;
const MOST_LEAN = 0.75;

// A smooth curve through `values` at the `times`: the natural cubic spline. Returns a function of the time.
export function createCurve(times, values) {
  const count = times.length;
  const bends = new Array(count).fill(0);
  const shares = new Array(count).fill(0);
  for (let i = 1; i < count - 1; i++) {
    const [before, after] = [times[i] - times[i - 1], times[i + 1] - times[i]];
    const pivot = 2 * (before + after) - before * shares[i - 1];
    const slopes =
      (values[i + 1] - values[i]) / after - (values[i] - values[i - 1]) / before;
    shares[i] = after / pivot;
    bends[i] = (6 * slopes - before * bends[i - 1]) / pivot;
  }
  for (let i = count - 2; i > 0; i--) bends[i] -= shares[i] * bends[i + 1];
  return (time) => {
    const at = clamp(time, times[0], times.at(-1));
    const next = times.findIndex((other) => other > at);
    const i = next < 0 ? count - 2 : Math.max(0, next - 1);
    const gap = times[i + 1] - times[i];
    const [left, right] = [(times[i + 1] - at) / gap, (at - times[i]) / gap];
    const bend = (left ** 3 - left) * bends[i] + (right ** 3 - right) * bends[i + 1];
    return left * values[i] + right * values[i + 1] + (bend * gap ** 2) / 6;
  };
}

// The value at `time` between `keys` [time, value], with soft starts and ends.
export function readKeys(keys, time) {
  const next = keys.findIndex(([at]) => at > time);
  if (next === 0) return keys[0][1];
  if (next < 0) return keys.at(-1)[1];
  const [[from, before], [to, after]] = [keys[next - 1], keys[next]];
  return lerp(before, after, easeBetween(from, to, time));
}

// Points in which a vehicle stops at the first of two equal places at the end, without rolling past it: after the stop
// the way there is mirrored, so that the curve arrives with no speed left.
function endInStop(points) {
  const stop = points.at(-2);
  if (!stop || stop.x !== points.at(-1).x || stop.z !== points.at(-1).z)
    return { points, stopsAt: Infinity };
  const way = points.slice(0, -1);
  const back = way
    .slice(0, -1)
    .reverse()
    .map((point) => ({ ...point, t: 2 * stop.t - point.t }));
  return { points: [...way, ...back], stopsAt: stop.t };
}

// Drives a vehicle like a stunt driver: through `points` { t, x, z } at exactly these seconds. `slide` are [time, angle]
// for how far the nose points to the left of the way it goes, and `skid` [time, share] for how hard the tyres slide.
// Lean and steering follow from the way, unless `lean` has [time, angle]. Returns a function that gives the driving
// state at a time.
export function createTrack({
  vehicle = 'auto',
  points,
  slide = [[0, 0]],
  skid = [[0, 0]],
  lean = null
}) {
  const numbers = getVehicleNumbers(vehicle);
  const way = endInStop(points);
  const times = way.points.map(({ t }) => t);
  const [readX, readZ] = ['x', 'z'].map((axis) => {
    const read = createCurve(
      times,
      way.points.map((point) => point[axis])
    );
    return (time) => read(Math.min(time, way.stopsAt));
  });
  const balance = createTilt();
  const states = [];
  let heading = null;
  for (let time = times[0]; time <= points.at(-1).t; time += STEP) {
    const [x, z] = [readX(time), readZ(time)];
    const [toX, toZ] = [readX(time + STEP) - x, readZ(time + STEP) - z];
    const pace = Math.hypot(toX, toZ) / STEP;
    const before = heading;
    // Whoever stands still has no direction, and keeps the last one.
    if (pace > 0.6) heading = Math.atan2(-toX, -toZ);
    heading ??= points[0].yaw ?? 0;
    const turn = before === null ? 0 : angleDifference(before, heading) / STEP;
    const angle = readKeys(slide, time);
    balance.update(getSidewaysAcceleration(pace, turn), STEP);
    const leaning = clamp(
      Math.atan((pace * turn) / PHYSICS.gravity),
      -MOST_LEAN,
      MOST_LEAN
    );
    const bend = Math.atan((numbers.wheelbase * turn) / Math.max(pace, 2));
    states.push({
      x,
      y: 0,
      z,
      yaw: heading + angle,
      speed: pace * Math.cos(angle),
      slip: pace * Math.sin(angle),
      skid: readKeys(skid, time),
      steer: clamp((bend - angle) / FULL_STEER, -1, 1),
      tilt: lean ? readKeys(lean, time) : vehicle === 'auto' ? balance.get() : leaning,
      halfWidth: numbers.halfWidth,
      halfLength: numbers.halfLength
    });
  }
  return (time) => {
    const place = clamp((time - times[0]) / STEP, 0, states.length - 1.001);
    const [from, to] = [states[Math.floor(place)], states[Math.floor(place) + 1]];
    const share = place % 1;
    const blended = { ...from };
    for (const key of ['x', 'z', 'speed', 'slip', 'skid', 'steer', 'tilt'])
      blended[key] = lerp(from[key], to[key], share);
    blended.yaw = from.yaw + angleDifference(from.yaw, to.yaw) * share;
    return blended;
  };
}
