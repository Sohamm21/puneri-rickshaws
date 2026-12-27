import { clamp, lerp, smoothingFactor } from '../../../shared/math.js';

// How quickly feet follow a kerb, so nobody jumps up or down it.
const RESPONSE = 14;
// A heavy body tips slowly, instead of fluttering over every dip it slides across.
const TIP_RESPONSE = 4;
// The most that the ground tilts a body, in radians.
const MAX_SLOPE = 0.12;
// Metres from the middle of a lying body to where the head and the feet rest.
const HALF_BODY = 0.75;

// Finds what the ground under somebody at `place` is like: its height, and for someone who fell
// how much their head is raised, in radians. `getGroundHeight` takes x and z.
export function findGround(getGroundHeight, { x, z, fall }) {
  if (!fall) return { height: getGroundHeight(x, z), slope: 0 };
  const { direction } = fall;
  const heightAt = (along) =>
    getGroundHeight(x + direction.x * along, z + direction.z * along);
  const head = heightAt(HALF_BODY);
  const feet = heightAt(-HALF_BODY);
  // A limp body sags between its two ends, but only partly into a hole or over an edge.
  const height = ((head + feet) / 2 + heightAt(0)) / 2;
  return { height, slope: clamp((head - feet) / (2 * HALF_BODY), -MAX_SLOPE, MAX_SLOPE) };
}

// Moves the ground that somebody is on towards `found`. Returns `found` for a newcomer.
export function followGround(ground, found, dt) {
  if (!ground) return found;
  const share = smoothingFactor(RESPONSE, dt);
  return {
    height: lerp(ground.height, found.height, share),
    slope: lerp(ground.slope, found.slope, smoothingFactor(TIP_RESPONSE, dt))
  };
}
