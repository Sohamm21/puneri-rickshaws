import { moveTowards } from '../math.js';

// Moves something with locked wheels on for one step, until friction has stopped it. `slider` has
// a `place` { x, z, yaw }, a `velocity` { x, z } and a `turn` in radians a second, and
// `canStandAt(place)` tells whether there is room for it. Where there is not, it stops moving,
// turning or both. Returns whether it is still going.
export function slideLocked(slider, dt, { friction, turnFriction }, canStandAt) {
  const { place, velocity, turn } = slider;
  const speed = Math.hypot(velocity.x, velocity.z);
  if (speed === 0 && turn === 0) return false;

  const moved = { x: place.x + velocity.x * dt, z: place.z + velocity.z * dt };
  const yaw = place.yaw + turn * dt;
  const reached = [
    { ...moved, yaw },
    { ...moved, yaw: place.yaw },
    { ...place, yaw }
  ].find(canStandAt);
  slider.place = reached ?? place;
  const hasMoved = reached?.x === moved.x && reached.z === moved.z;
  const share = hasMoved ? moveTowards(speed, 0, friction * dt) / (speed || 1) : 0;
  slider.velocity = { x: velocity.x * share, z: velocity.z * share };
  slider.turn = reached?.yaw === yaw ? moveTowards(turn, 0, turnFriction * dt) : 0;
  return true;
}
