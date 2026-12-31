import { ACCIDENT, TRAFFIC } from '../../../shared/config.js';
import { clamp } from '../../../shared/math.js';

// The springs of a car. A kind with other ones says so in TRAFFIC.
const CAR_SPRINGS = { stiffness: 260, damping: 9, lean: 0 };
const LONGEST_STEP = 1 / 60;
const MAX_FRAME_TIME = 0.1;
// Axles sit this share of the way from the middle to the ends.
const AXLE_SHARE = 0.68;
// Metres in one picture that nobody drives.
const JUMP = 5;
const AXES = ['height', 'pitch', 'roll'];

// How a vehicle would stand with its wheels resting on the ground below them.
function getStance({ x, z, yaw }, { halfWidth, halfLength }, getHoleDepth) {
  const axle = halfLength * AXLE_SHARE;
  const heightAt = (right, back) =>
    -getHoleDepth(
      x + Math.cos(yaw) * right + Math.sin(yaw) * back,
      z - Math.sin(yaw) * right + Math.cos(yaw) * back
    );
  const [frontLeft, frontRight] = [-halfWidth, halfWidth].map((right) =>
    heightAt(right, -axle)
  );
  const [rearLeft, rearRight] = [-halfWidth, halfWidth].map((right) =>
    heightAt(right, axle)
  );
  return {
    height: (frontLeft + frontRight + rearLeft + rearRight) / 4,
    pitch: Math.atan((frontLeft + frontRight - rearLeft - rearRight) / (4 * axle)),
    roll: Math.atan((frontRight + rearRight - frontLeft - rearLeft) / (4 * halfWidth))
  };
}

// Lets one vehicle of the traffic rock on its springs over the ground, which is `getHoleDepth` deep, below 0 where it is
// higher. It is simpler than the rickshaw's own suspension.js, because there are many of them and nobody drives them.
// Returns metres up, and radians nose up and right side up.
export function createVehicleBounce(getHoleDepth) {
  const body = { height: 0, pitch: 0, roll: 0 };
  const velocity = { height: 0, pitch: 0, roll: 0 };
  let lastCrash = null;
  // Where it was, to notice when it comes back somewhere else.
  let last = null;

  // Rocks the body once when the vehicle has an accident.
  function feelCrash({ crash }, { stiffness }) {
    if (crash && crash !== lastCrash) {
      const { pitch, roll, hardest } = ACCIDENT.jolt;
      // Soft springs would swing further after the same jolt.
      const share = Math.sqrt(stiffness / CAR_SPRINGS.stiffness);
      velocity.pitch += share * clamp(crash.jolt.along * pitch, -hardest, hardest);
      velocity.roll += share * clamp(crash.jolt.across * roll, -hardest, hardest);
    }
    lastCrash = crash;
  }

  return function update(place, vehicle, frameTime) {
    const { isTwoWheeler, springs = CAR_SPRINGS } = TRAFFIC.kinds[vehicle.kind];
    // Both wheels of a two-wheeler run in one line, so a hole cannot rock it sideways.
    const size = isTwoWheeler ? { ...vehicle, halfWidth: 0.01 } : vehicle;
    const stance = getStance(place, size, getHoleDepth);
    if (isTwoWheeler) stance.roll = 0;
    else stance.roll += springs.lean * (place.cornering ?? 0);
    const hasJumped = !last || Math.hypot(place.x - last.x, place.z - last.z) > JUMP;
    last = { x: place.x, z: place.z };
    if (hasJumped) {
      Object.assign(body, stance);
      Object.assign(velocity, { height: 0, pitch: 0, roll: 0 });
    }
    feelCrash(vehicle, springs);
    let left = clamp(frameTime, 0, MAX_FRAME_TIME);
    while (left > 0) {
      const dt = Math.min(left, LONGEST_STEP);
      for (const axis of AXES) {
        const pull =
          (stance[axis] - body[axis]) * springs.stiffness -
          velocity[axis] * springs.damping;
        velocity[axis] += pull * dt;
        body[axis] += velocity[axis] * dt;
      }
      left -= dt;
    }
    return body;
  };
}
