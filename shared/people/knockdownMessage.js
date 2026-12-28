import { MOVES, RICKSHAW, WORLD } from '../config.js';
import { angleDifference, clamp } from '../math.js';

// How the page of whoever knocked somebody over tells the server, and the server everybody. A fall
// follows from these numbers alone, so it looks the same on every page: whole numbers in
// hundredths, after the number of the person.
const STEPS = 100;
const COUNT = 9;
const FURTHEST = (WORLD.groundSize / 2) * STEPS;
const FASTEST = RICKSHAW.maxSpeed * MOVES.speedSlack;

// The message about `crosser`, who has just been knocked over by a rickshaw with this driving state.
export function packKnockdown({ id, distance, offset, turn, fall }, rickshaw) {
  const numbers = [
    distance,
    offset,
    angleDifference(0, turn),
    fall.pose,
    rickshaw.x,
    rickshaw.z,
    angleDifference(0, rickshaw.yaw),
    rickshaw.speed
  ];
  return [id, ...numbers.map((number) => Math.round(number * STEPS))];
}

// Reads a message from anybody. Returns { id, place, pose, rickshaw }, or null if it makes no sense
// for `count` people.
export function readKnockdown(message, count) {
  if (!Array.isArray(message) || message.length !== COUNT) return null;
  if (!message.every(Number.isInteger)) return null;
  const [id, ...steps] = message;
  if (id < 0 || id >= count || steps.some((step) => Math.abs(step) > FURTHEST)) {
    return null;
  }
  const [distance, offset, turn, pose, x, z, yaw, speed] = steps.map(
    (step) => step / STEPS
  );
  return {
    id,
    place: { distance, offset, turn },
    pose: clamp(pose, 0, 1),
    rickshaw: { x, z, yaw, speed: clamp(speed, -FASTEST, FASTEST) }
  };
}
