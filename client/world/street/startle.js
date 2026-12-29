import { BACKFIRE } from '../../../shared/config.js';
import { angleDifference, clamp, lerp } from '../../../shared/math.js';

const { startle: STARTLE } = BACKFIRE;
// Hands over the ears, as in the pose of walkCycle.js.
const OVER_EARS = 3;

// How far the hands are up, from 0 to 1, `age` seconds after somebody noticed the bang.
function getAmount({ age, length }) {
  if (age < 0) return 0;
  const { up, down } = STARTLE;
  const share = clamp(Math.min(age / up, (length - age) / down), 0, 1);
  return share * share * (3 - 2 * share);
}

// People who hear a bang cover their ears and look where it came from.
export function createStartle(random = Math.random) {
  // For each person who is startled: { age, length, turn }.
  const startled = new Map();

  // Lets `person`, who stands at `place` { x, z, yaw }, notice a bang at `source` { x, z }.
  function scare(person, place, source) {
    const towards = Math.atan2(place.x - source.x, place.z - source.z);
    const { slowest, shortest, longest, mostTurn } = STARTLE;
    startled.set(person, {
      // Somebody whose hands are up already keeps them there.
      age: startled.has(person) ? STARTLE.up : -random() * slowest,
      length: lerp(shortest, longest, random()),
      turn: clamp(-angleDifference(place.yaw, towards), -mostTurn, mostTurn)
    });
  }

  function update(dt) {
    for (const [person, state] of startled) {
      state.age += dt;
      if (state.age > state.length) startled.delete(person);
    }
  }

  // How somebody with `pose` and `hand`, as in walkCycle.js, looks now, or null if nothing scared them.
  function getPose(person, pose, hand) {
    const state = startled.get(person);
    if (!state) return null;
    const amount = getAmount(state);
    const [drop, right, left, head] = pose;
    return {
      pose: [
        drop,
        lerp(right, OVER_EARS, amount),
        lerp(left, OVER_EARS, amount),
        lerp(head, state.turn, amount)
      ],
      hand: hand * (1 - amount)
    };
  }

  return { scare, update, getPose };
}
