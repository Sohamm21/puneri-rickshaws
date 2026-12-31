import { angleDifference, clamp, lerp } from '../math.js';

// Metres between two samples of a trip.
const STEP = 2;
// How far behind and ahead of somebody others are looked for along their trip.
const BEHIND = 30;
const AHEAD = 62;

// Spreads samples evenly over a closed line of points { x, z, ...numbers }, about STEP metres apart. With
// `startsAgain` the line is open, and one step leads from its end to its start.
function resample(points, startsAgain) {
  const starts = [0];
  points.forEach((point, i) => {
    const next = points[(i + 1) % points.length];
    if (startsAgain && i === points.length - 1) return;
    starts.push(starts[i] + Math.hypot(next.x - point.x, next.z - point.z));
  });
  const length = starts.at(-1);
  const steps = Math.round(length / STEP);
  const count = startsAgain ? steps + 1 : steps;
  const names = Object.keys(points[0]);
  let index = 0;
  const samples = Array.from({ length: count }, (_, i) => {
    const distance = (i / steps) * length;
    while (starts[index + 1] <= distance && index < starts.length - 2) index++;
    const share = (distance - starts[index]) / (starts[index + 1] - starts[index]);
    const [from, to] = [points[index], points[(index + 1) % points.length]];
    // Lists and names cannot be blended, so they change halfway.
    return Object.fromEntries(
      names.map((name) => [
        name,
        typeof from[name] === 'number'
          ? lerp(from[name], to[name], share)
          : (share < 0.5 ? from : to)[name]
      ])
    );
  });
  const step = length / steps;
  return { samples, length: count * step, step };
}

// A round trip along the closed line of `points`, each { x, z } with any other numbers that `read` should
// give back. It is used like the path of a road from roadPath.js, but distances go round and round, and
// only the part of it near a known place is ever looked at. With `startsAgain` its end does not lead back to
// its start: whoever gets there is at the start at once.
export function createTripPath(points, { startsAgain = false } = {}) {
  const { samples, length, step } = resample(points, startsAgain);
  const count = samples.length;
  const getSample = (index) => samples[((index % count) + count) % count];
  // The samples before and after one, without looking across the jump back to the start.
  const getNeighbours = (i) => [
    startsAgain && i === 0 ? samples[0] : getSample(i - 1),
    startsAgain && i === count - 1 ? samples[i] : getSample(i + 1)
  ];
  for (let i = 0; i < count; i++) {
    const [before, after] = getNeighbours(i);
    samples[i].yaw = Math.atan2(before.x - after.x, before.z - after.z);
  }
  for (let i = 0; i < count; i++) {
    // How sharply it bends to the right, in radians per metre.
    const [before, after] = getNeighbours(i);
    const change = angleDifference(before.yaw, after.yaw);
    samples[i].bend = -change / (2 * step);
    // How far it turns until the next sample.
    samples[i].turn = angleDifference(samples[i].yaw, getSample(i + 1).yaw);
  }
  // The places alone, because `locate` goes through many of them for everybody a driver sees.
  const sampleXs = Float64Array.from(samples, ({ x }) => x);
  const sampleZs = Float64Array.from(samples, ({ z }) => z);

  // The place that is this far along the trip and `offset` metres to the right of it.
  function at(distance, offset = 0) {
    const place = distance / step;
    const index = Math.floor(place);
    const from = getSample(index);
    const isJump = startsAgain && from === samples[count - 1];
    const share = isJump ? 0 : place - index;
    const to = getSample(index + 1);
    const yaw = from.yaw + from.turn * share;
    return {
      x: lerp(from.x, to.x, share) + Math.cos(yaw) * offset,
      z: lerp(from.z, to.z, share) - Math.sin(yaw) * offset,
      yaw,
      bend: lerp(from.bend, to.bend, share)
    };
  }

  // Everything else that is known about the trip there.
  const read = (distance) => getSample(Math.round(distance / step));

  // Where a place is along the trip, close to the distance `around`, or null if it is further along than
  // anybody there cares about. The distance goes on from `around`, also past the end of the trip.
  function locate(x, z, around) {
    const first = Math.floor((around - BEHIND) / step);
    const last = Math.ceil((around + AHEAD) / step);
    let best = null;
    let least = Infinity;
    let i = ((first % count) + count) % count;
    for (let index = first; index <= last; index++) {
      const awayX = sampleXs[i] - x;
      const awayZ = sampleZs[i] - z;
      const gap = awayX * awayX + awayZ * awayZ;
      if (gap < least) {
        least = gap;
        best = index;
      }
      i = i + 1 === count ? 0 : i + 1;
    }
    if (best === first || best === last) return null;
    const { x: sampleX, z: sampleZ, yaw } = getSample(best);
    const [awayX, awayZ] = [x - sampleX, z - sampleZ];
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const along = -sin * awayX - cos * awayZ;
    return {
      distance: best * step + clamp(along, -step, step),
      offset: cos * awayX - sin * awayZ,
      yaw
    };
  }

  // The same distance, between 0 and the length of the trip. One that already is comes back exactly as it
  // was, so nobody seems to start another round because of a rounding error.
  function wrap(distance) {
    if (distance >= 0 && distance < length) return distance;
    return ((distance % length) + length) % length;
  }

  return { isLoop: true, startsAgain, length, step, samples, at, read, locate, wrap };
}
