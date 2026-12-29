import { clamp } from '../../shared/math.js';

const GRAVITY = 9.81;

// A thing on strings of `length` metres. It swings by the forces in the cabin and comes to rest after
// a while. Angles are in radians, and never more than `most`.
export function createSwing({ length, damping, most }) {
  const forward = { angle: 0, rate: 0 };
  const sideways = { angle: 0, rate: 0 };

  // Moves one direction on, pushed by `push` in metres per second squared.
  function swing(direction, push, dt) {
    const pull = -GRAVITY * Math.sin(direction.angle) + push * Math.cos(direction.angle);
    direction.rate += (pull / length - damping * direction.rate) * dt;
    direction.angle += direction.rate * dt;
    if (Math.abs(direction.angle) <= most) return;
    direction.angle = clamp(direction.angle, -most, most);
    direction.rate = 0;
  }

  // `braking` pushes it to the front and `cornering` to the left, for a turn to the right. Returns both angles.
  function update({ braking, cornering }, dt) {
    // Small steps, because a slow frame would throw it about.
    const steps = Math.max(1, Math.ceil(dt / 0.01));
    for (let i = 0; i < steps; i++) {
      swing(forward, braking, dt / steps);
      swing(sideways, cornering, dt / steps);
    }
    return { forward: forward.angle, sideways: sideways.angle };
  }

  return { update };
}
