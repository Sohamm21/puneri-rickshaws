export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from, to, amount) {
  return from + (to - from) * amount;
}

export function moveTowards(value, target, maxStep) {
  return value + clamp(target - value, -maxStep, maxStep);
}

// Shortest signed turn from one angle to another, in radians.
export function angleDifference(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// Fraction of the remaining distance to cover this step. Gives the same result at any frame rate.
export function smoothingFactor(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}
