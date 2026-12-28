import { ACCIDENT, TRAFFIC } from '../../../shared/config.js';
import { clamp } from '../../../shared/math.js';

const STIFFNESS = 260;
const DAMPING = 9;
const LONGEST_STEP = 1 / 60;
const MAX_FRAME_TIME = 0.1;
// Axles sit this share of the way from the middle to the ends.
const AXLE_SHARE = 0.68;
const AXES = ['height', 'pitch', 'roll'];

// How a vehicle would stand with its wheels resting in the potholes below them.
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

// Lets one vehicle of the traffic rock on its springs over potholes. It is simpler than the
// rickshaw's own suspension.js, because there are many of them and nobody drives them. Returns
// metres up, and radians nose up and right side up.
export function createVehicleBounce(getHoleDepth) {
  const body = { height: 0, pitch: 0, roll: 0 };
  const velocity = { height: 0, pitch: 0, roll: 0 };
  let lastCrash = null;

  // Rocks the body once when the vehicle has an accident.
  function feelCrash({ crash }) {
    if (crash && crash !== lastCrash) {
      const { pitch, roll, hardest } = ACCIDENT.jolt;
      velocity.pitch += clamp(crash.jolt.along * pitch, -hardest, hardest);
      velocity.roll += clamp(crash.jolt.across * roll, -hardest, hardest);
    }
    lastCrash = crash;
  }

  return function update(place, vehicle, frameTime) {
    const { isTwoWheeler } = TRAFFIC.kinds[vehicle.kind];
    // Both wheels of a two-wheeler run in one line, so a hole cannot rock it sideways.
    const size = isTwoWheeler ? { ...vehicle, halfWidth: 0.01 } : vehicle;
    const stance = getStance(place, size, getHoleDepth);
    if (isTwoWheeler) stance.roll = 0;
    feelCrash(vehicle);
    let left = clamp(frameTime, 0, MAX_FRAME_TIME);
    while (left > 0) {
      const dt = Math.min(left, LONGEST_STEP);
      for (const axis of AXES) {
        const pull = (stance[axis] - body[axis]) * STIFFNESS - velocity[axis] * DAMPING;
        velocity[axis] += pull * dt;
        body[axis] += velocity[axis] * dt;
      }
      left -= dt;
    }
    return body;
  };
}
