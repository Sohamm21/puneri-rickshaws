import { clamp } from '../../shared/math.js';

// What each button for driving does while a thumb is on it.
const PADS = {
  forward: { throttle: 1 },
  back: { throttle: -1 },
  left: { steer: 1 },
  right: { steer: -1 },
  // It sounds once when a thumb comes onto it, see touchControls.js.
  horn: {}
};

// The number of the pad nearest to a thumb at { x, y }. `middles` are { x, y } too. A thumb that slides from
// one to the next, or a little beside them, does not have to be lifted.
export function findNearestPad({ x, y }, middles) {
  const distances = middles.map((middle) => Math.hypot(middle.x - x, middle.y - y));
  return distances.indexOf(Math.min(...distances));
}

// The name of the one of `pads` that a thumb at { x, y } works, each as { name, x, y, radius }. Only a thumb right on
// the horn sounds it, and one that leaves it steers once it is on a steering button. `held` is the pad it had before.
export function findPad(thumb, pads, held) {
  const touched = pads.find(
    ({ x, y, radius }) => Math.hypot(x - thumb.x, y - thumb.y) <= radius
  );
  if (touched) return touched.name;
  if (held === 'horn') return held;
  const others = pads.filter(({ name }) => name !== 'horn');
  return others[findNearestPad(thumb, others)].name;
}

// What the pads with these names ask for together, as { throttle, brake, steer } like keyboard.js. There is
// no button for the handbrake: braking in a turn pulls it, if the vehicle `canSlide` at its speed.
export function getPadControls(names, canSlide = false) {
  const nothing = { throttle: 0, brake: 0, steer: 0 };
  const controls = names.reduce((sum, name) => addControls(sum, PADS[name]), nothing);
  const isDrift = canSlide && controls.throttle < 0 && controls.steer !== 0;
  return isDrift ? { ...controls, brake: 1 } : controls;
}

// Two ways to drive at once. Whatever is held on either of them counts.
export function addControls(one, { throttle = 0, brake = 0, steer = 0 }) {
  return {
    throttle: clamp(one.throttle + throttle, -1, 1),
    brake: Math.max(one.brake, brake),
    steer: clamp(one.steer + steer, -1, 1)
  };
}
