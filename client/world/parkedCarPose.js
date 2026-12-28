import { getCrossfall } from '../../shared/street/roadSurface.js';
import { lerp, smoothingFactor } from '../../shared/math.js';
import { getDirections } from '../../shared/traffic/impact.js';

// Distance from the middle of a car to its wheels, sideways.
const HALF_TRACK = 0.7;
// Per second, so that wheels go up a kerb quickly but not at once.
const CLIMB_RATE = 15;

// Height of the ground below a car, and how far it leans sideways.
function getGround(place, surfaceHeightAt) {
  const { right } = getDirections(place.yaw);
  const heightAt = (side) =>
    surfaceHeightAt(place.x + right.x * side, place.z + right.z * side);
  return {
    height: (heightAt(-HALF_TRACK) + heightAt(HALF_TRACK)) / 2,
    lean: getCrossfall(surfaceHeightAt, place, HALF_TRACK)
  };
}

// How a car is drawn that nobody has touched. Its wheels are `lift` metres higher and `lean`
// radians further to the left than where it was parked, and its body rocks above them by `pitch`
// and `roll`.
export function createRestingPose(place) {
  return { ...place, lift: 0, lean: 0, pitch: 0, roll: 0 };
}

// How to draw a car one step later. `sway` { pitch, roll } comes from its springs.
export function getNextPose({ home, place, pose }, { pitch, roll }, surfaceHeightAt, dt) {
  const [ground, homeGround] = [place, home].map((at) => getGround(at, surfaceHeightAt));
  const share = smoothingFactor(CLIMB_RATE, dt);
  return {
    ...place,
    lift: lerp(pose.lift, ground.height - homeGround.height, share),
    lean: lerp(pose.lean, ground.lean - homeGround.lean, share),
    pitch,
    roll
  };
}

// A pose part of the way from one to another.
export function blendPoses(from, to, progress) {
  return Object.fromEntries(
    Object.keys(to).map((key) => [key, lerp(from[key], to[key], progress)])
  );
}
